import { z } from 'zod';
import { ModifierSpecSchema } from './types';

export const REALM_IDS = [
  'OLYMPUS',
  'ATLANTIS',
  'TARTARUS',
  'SKY',
  'ELYSIAN_FIELDS',
  'GARDEN_OF_HESPERIDES',
] as const;

export const RealmIdSchema = z.enum(REALM_IDS);
export type RealmId = z.infer<typeof RealmIdSchema>;

export const RealmCodeSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);
export type RealmCode = z.infer<typeof RealmCodeSchema>;

export const RealmDefinitionSchema = z.object({
  id: RealmIdSchema,
  code: RealmCodeSchema,
  shortCode: z.string().min(2).max(4),
  patronGod: z.enum(['ZEUS', 'POSEIDON', 'HADES', 'HERA', 'DEMETER', 'HESTIA']),
  palette: z.object({
    deepSea: z.string(),
    coastalSea: z.string(),
    beach: z.string(),
    plains: z.string(),
    forest: z.string(),
    mountain: z.string(),
    sacredGrove: z.string(),
    gridStroke: z.string(),
  }),
  naturalTraits: z.array(z.string()),
  modifiers: z.array(ModifierSpecSchema),
});

export type RealmDefinition = z.infer<typeof RealmDefinitionSchema>;

const RAW_REALMS: Record<RealmId, RealmDefinition> = {
  OLYMPUS: {
    id: 'OLYMPUS',
    code: 1,
    shortCode: 'OLY',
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
    naturalTraits: ['gold_veins', 'sacred_groves', 'mountain_passes'],
    modifiers: [
      { target: 'gold_production', operation: 'mul', value: 1.05 },
      { target: 'faith_production', operation: 'mul', value: 1.05 },
    ],
  },
  ATLANTIS: {
    id: 'ATLANTIS',
    code: 2,
    shortCode: 'ATL',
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
    naturalTraits: ['coastal_timber', 'abundant_fisheries', 'swift_currents'],
    modifiers: [
      { target: 'wood_production', operation: 'mul', value: 1.05 },
      { target: 'fleet_speed', operation: 'mul', value: 1.05 },
    ],
  },
  TARTARUS: {
    id: 'TARTARUS',
    code: 3,
    shortCode: 'TAR',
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
    naturalTraits: ['volcanic_marble', 'deep_ore', 'sparse_pastures'],
    modifiers: [
      { target: 'stone_production', operation: 'mul', value: 1.05 },
      { target: 'gold_production', operation: 'mul', value: 1.05 },
    ],
  },
  SKY: {
    id: 'SKY',
    code: 4,
    shortCode: 'SKY',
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
    naturalTraits: ['high_terraces', 'balanced_harvest', 'civic_harmony'],
    modifiers: [
      { target: 'grain_production', operation: 'mul', value: 1.05 },
      { target: 'joy_flat', operation: 'add', value: 2 },
    ],
  },
  ELYSIAN_FIELDS: {
    id: 'ELYSIAN_FIELDS',
    code: 5,
    shortCode: 'ELY',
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
    naturalTraits: ['fertile_plains', 'dense_groves', 'rapid_growth'],
    modifiers: [
      { target: 'grain_production', operation: 'mul', value: 1.08 },
      { target: 'wood_production', operation: 'mul', value: 1.04 },
    ],
  },
  GARDEN_OF_HESPERIDES: {
    id: 'GARDEN_OF_HESPERIDES',
    code: 6,
    shortCode: 'HES',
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
    naturalTraits: ['sheltered_enclaves', 'hearth_stone', 'sacred_faith'],
    modifiers: [
      { target: 'stone_production', operation: 'mul', value: 1.05 },
      { target: 'faith_production', operation: 'mul', value: 1.05 },
    ],
  },
};

export const RealmRegistrySchema = z.record(RealmIdSchema, RealmDefinitionSchema);

export const REALM_REGISTRY: Record<RealmId, RealmDefinition> =
  RealmRegistrySchema.parse(RAW_REALMS);

export const ALL_REALMS: RealmDefinition[] = Object.values(REALM_REGISTRY).sort(
  (a, b) => a.code - b.code
);

export function getRealmByCode(code: number): RealmDefinition | null {
  return ALL_REALMS.find((realm) => realm.code === code) ?? null;
}

export function getRealmCode(realm: RealmId): RealmCode {
  return REALM_REGISTRY[realm].code;
}
