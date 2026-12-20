import { z } from 'zod';
import { UnitRoleSchema } from './units';

export const DOCTRINE_IDS = [
  'PHALANX',
  'FLANK_CHARGE',
  'ARROW_VOLLEY',
  'MYTHIC_ASSAULT',
  'SWIFT_RAID',
] as const;

export const DoctrineIdSchema = z.enum(DOCTRINE_IDS);
export type DoctrineId = z.infer<typeof DoctrineIdSchema>;

export const DoctrineDefinitionSchema = z.object({
  id: DoctrineIdSchema,
  attackMultiplier: z.number().positive(),
  defenseMultiplier: z.number().positive(),
  lootMultiplier: z.number().positive(),
  casualtyMultiplier: z.number().positive(),
  matchups: z.record(DoctrineIdSchema, z.number().positive()),
  roleAttackBonuses: z.record(UnitRoleSchema, z.number().positive()).default({
    infantry: 1,
    ranged: 1,
    cavalry: 1,
    siege: 1,
    hero: 1,
    mythic: 1,
    scout: 1,
    transport: 1,
    warship: 1,
    colony: 1,
  }),
  roleDefenseBonuses: z.record(UnitRoleSchema, z.number().positive()).default({
    infantry: 1,
    ranged: 1,
    cavalry: 1,
    siege: 1,
    hero: 1,
    mythic: 1,
    scout: 1,
    transport: 1,
    warship: 1,
    colony: 1,
  }),
});

export type DoctrineDefinition = z.infer<typeof DoctrineDefinitionSchema>;

const BASE_ROLE_MULT = {
  infantry: 1,
  ranged: 1,
  cavalry: 1,
  siege: 1,
  hero: 1,
  mythic: 1,
  scout: 1,
  transport: 1,
  warship: 1,
  colony: 1,
};

const RAW_DOCTRINES: Record<DoctrineId, DoctrineDefinition> = {
  PHALANX: {
    id: 'PHALANX',
    attackMultiplier: 1.0,
    defenseMultiplier: 1.15,
    lootMultiplier: 0.95,
    casualtyMultiplier: 0.92,
    matchups: {
      PHALANX: 1.0,
      FLANK_CHARGE: 1.22,
      ARROW_VOLLEY: 0.85,
      MYTHIC_ASSAULT: 0.88,
      SWIFT_RAID: 1.18,
    },
    roleAttackBonuses: { ...BASE_ROLE_MULT, infantry: 1.1 },
    roleDefenseBonuses: { ...BASE_ROLE_MULT, infantry: 1.22, hero: 1.12 },
  },
  FLANK_CHARGE: {
    id: 'FLANK_CHARGE',
    attackMultiplier: 1.08,
    defenseMultiplier: 0.96,
    lootMultiplier: 1.05,
    casualtyMultiplier: 1.04,
    matchups: {
      PHALANX: 0.82,
      FLANK_CHARGE: 1.0,
      ARROW_VOLLEY: 1.24,
      MYTHIC_ASSAULT: 0.98,
      SWIFT_RAID: 1.05,
    },
    roleAttackBonuses: { ...BASE_ROLE_MULT, cavalry: 1.25, siege: 1.1 },
    roleDefenseBonuses: { ...BASE_ROLE_MULT, cavalry: 1.08 },
  },
  ARROW_VOLLEY: {
    id: 'ARROW_VOLLEY',
    attackMultiplier: 1.06,
    defenseMultiplier: 1.04,
    lootMultiplier: 0.98,
    casualtyMultiplier: 0.95,
    matchups: {
      PHALANX: 1.2,
      FLANK_CHARGE: 0.82,
      ARROW_VOLLEY: 1.0,
      MYTHIC_ASSAULT: 1.05,
      SWIFT_RAID: 0.86,
    },
    roleAttackBonuses: { ...BASE_ROLE_MULT, ranged: 1.28, siege: 1.06 },
    roleDefenseBonuses: { ...BASE_ROLE_MULT, ranged: 1.14 },
  },
  MYTHIC_ASSAULT: {
    id: 'MYTHIC_ASSAULT',
    attackMultiplier: 1.12,
    defenseMultiplier: 0.98,
    lootMultiplier: 1.0,
    casualtyMultiplier: 1.05,
    matchups: {
      PHALANX: 1.14,
      FLANK_CHARGE: 1.04,
      ARROW_VOLLEY: 0.96,
      MYTHIC_ASSAULT: 1.0,
      SWIFT_RAID: 1.12,
    },
    roleAttackBonuses: { ...BASE_ROLE_MULT, mythic: 1.28, hero: 1.05 },
    roleDefenseBonuses: { ...BASE_ROLE_MULT, mythic: 1.15 },
  },
  SWIFT_RAID: {
    id: 'SWIFT_RAID',
    attackMultiplier: 0.98,
    defenseMultiplier: 0.92,
    lootMultiplier: 1.28,
    casualtyMultiplier: 0.82,
    matchups: {
      PHALANX: 0.84,
      FLANK_CHARGE: 0.95,
      ARROW_VOLLEY: 1.18,
      MYTHIC_ASSAULT: 0.9,
      SWIFT_RAID: 1.0,
    },
    roleAttackBonuses: { ...BASE_ROLE_MULT, cavalry: 1.12, scout: 1.15 },
    roleDefenseBonuses: { ...BASE_ROLE_MULT, scout: 1.1 },
  },
};

export const DoctrineRegistrySchema = z.record(
  DoctrineIdSchema,
  DoctrineDefinitionSchema
);

export const DOCTRINE_REGISTRY: Record<DoctrineId, DoctrineDefinition> =
  DoctrineRegistrySchema.parse(RAW_DOCTRINES);

export const ALL_DOCTRINES: DoctrineDefinition[] = Object.values(DOCTRINE_REGISTRY);

export function parseDoctrineId(value: string): DoctrineId | null {
  const result = DoctrineIdSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function getDoctrineMatchupMultiplier(
  doctrine: DoctrineId,
  opposingDoctrine: DoctrineId
): number {
  return DOCTRINE_REGISTRY[doctrine].matchups[opposingDoctrine];
}
