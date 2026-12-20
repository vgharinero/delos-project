import { z } from 'zod';
import { MinorGodIdSchema } from './minor-gods';
import { RealmIdSchema } from './realms';
import {
  CoreResourceKeySchema,
  ModifierSpecSchema,
  type ModifierSpec,
} from './types';

export const MAJOR_GOD_IDS = [
  'ZEUS',
  'POSEIDON',
  'HADES',
  'HERA',
  'DEMETER',
  'HESTIA',
] as const;

export const MajorGodIdSchema = z.enum(MAJOR_GOD_IDS);
export type MajorGodId = z.infer<typeof MajorGodIdSchema>;

export const MajorGodDefinitionSchema = z.object({
  id: MajorGodIdSchema,
  realm: RealmIdSchema,
  accentHex: z.string(),
  secondaryHex: z.string(),
  resourceBonuses: z.record(CoreResourceKeySchema, z.number().positive()),
  buildTimeMultiplier: z.number().positive(),
  fleetSpeedMultiplier: z.number().positive(),
  joyBonus: z.number(),
  workersBonus: z.number(),
  faithBonus: z.number().positive(),
  storageBonus: z.number().positive(),
  modifiers: z.array(ModifierSpecSchema),
  minorGodChoices: z.object({
    2: z.tuple([MinorGodIdSchema, MinorGodIdSchema]),
    3: z.tuple([MinorGodIdSchema, MinorGodIdSchema]),
    4: z.tuple([MinorGodIdSchema, MinorGodIdSchema]),
  }),
});

export type MajorGodDefinition = z.infer<typeof MajorGodDefinitionSchema>;

function buildGodModifiers(stats: {
  resourceBonuses: Record<'wood' | 'stone' | 'grain' | 'gold', number>;
  buildTimeMultiplier: number;
  fleetSpeedMultiplier: number;
  joyBonus: number;
  workersBonus: number;
  faithBonus: number;
  storageBonus: number;
}): ModifierSpec[] {
  const mods: ModifierSpec[] = [];

  if (stats.resourceBonuses.wood !== 1) {
    mods.push({
      target: 'wood_production',
      operation: 'mul',
      value: stats.resourceBonuses.wood,
    });
  }
  if (stats.resourceBonuses.stone !== 1) {
    mods.push({
      target: 'stone_production',
      operation: 'mul',
      value: stats.resourceBonuses.stone,
    });
  }
  if (stats.resourceBonuses.grain !== 1) {
    mods.push({
      target: 'grain_production',
      operation: 'mul',
      value: stats.resourceBonuses.grain,
    });
  }
  if (stats.resourceBonuses.gold !== 1) {
    mods.push({
      target: 'gold_production',
      operation: 'mul',
      value: stats.resourceBonuses.gold,
    });
  }
  if (stats.faithBonus !== 1) {
    mods.push({
      target: 'faith_production',
      operation: 'mul',
      value: stats.faithBonus,
    });
    mods.push({
      target: 'faith_capacity',
      operation: 'mul',
      value: stats.faithBonus,
    });
  }
  if (stats.storageBonus !== 1) {
    mods.push({
      target: 'storage_capacity',
      operation: 'mul',
      value: stats.storageBonus,
    });
  }
  if (stats.buildTimeMultiplier !== 1) {
    mods.push({
      target: 'build_time',
      operation: 'mul',
      value: stats.buildTimeMultiplier,
    });
  }
  if (stats.fleetSpeedMultiplier !== 1) {
    mods.push({
      target: 'fleet_speed',
      operation: 'mul',
      value: stats.fleetSpeedMultiplier,
    });
  }
  if (stats.workersBonus !== 0) {
    mods.push({
      target: 'workers_cap',
      operation: 'add',
      value: stats.workersBonus,
    });
  }
  if (stats.joyBonus !== 0) {
    mods.push({
      target: 'joy_flat',
      operation: 'add',
      value: stats.joyBonus,
    });
  }

  return mods;
}

const ZEUS_STATS = {
  resourceBonuses: { wood: 1.0, stone: 1.0, grain: 1.0, gold: 1.15 },
  buildTimeMultiplier: 0.9,
  fleetSpeedMultiplier: 1.1,
  joyBonus: 2,
  workersBonus: 0,
  faithBonus: 1.15,
  storageBonus: 1.0,
};

const POSEIDON_STATS = {
  resourceBonuses: { wood: 1.15, stone: 1.0, grain: 1.1, gold: 1.0 },
  buildTimeMultiplier: 1.0,
  fleetSpeedMultiplier: 1.3,
  joyBonus: 0,
  workersBonus: 4,
  faithBonus: 1.0,
  storageBonus: 1.05,
};

const HADES_STATS = {
  resourceBonuses: { wood: 1.0, stone: 1.15, grain: 1.0, gold: 1.25 },
  buildTimeMultiplier: 1.0,
  fleetSpeedMultiplier: 1.0,
  joyBonus: -1,
  workersBonus: 6,
  faithBonus: 1.1,
  storageBonus: 1.1,
};

const HERA_STATS = {
  resourceBonuses: { wood: 1.05, stone: 1.05, grain: 1.15, gold: 1.05 },
  buildTimeMultiplier: 0.95,
  fleetSpeedMultiplier: 1.0,
  joyBonus: 6,
  workersBonus: 6,
  faithBonus: 1.1,
  storageBonus: 1.05,
};

const DEMETER_STATS = {
  resourceBonuses: { wood: 1.15, stone: 1.0, grain: 1.3, gold: 1.0 },
  buildTimeMultiplier: 1.0,
  fleetSpeedMultiplier: 1.0,
  joyBonus: 4,
  workersBonus: 8,
  faithBonus: 1.05,
  storageBonus: 1.15,
};

const HESTIA_STATS = {
  resourceBonuses: { wood: 1.1, stone: 1.2, grain: 1.1, gold: 1.05 },
  buildTimeMultiplier: 0.85,
  fleetSpeedMultiplier: 1.0,
  joyBonus: 8,
  workersBonus: 2,
  faithBonus: 1.2,
  storageBonus: 1.2,
};

const RAW_MAJOR_GODS: Record<MajorGodId, MajorGodDefinition> = {
  ZEUS: {
    id: 'ZEUS',
    realm: 'OLYMPUS',
    accentHex: '#E5B84B',
    secondaryHex: '#4F8FEA',
    ...ZEUS_STATS,
    modifiers: buildGodModifiers(ZEUS_STATS),
    minorGodChoices: {
      2: ['ATHENA', 'HERMES'],
      3: ['APOLLO', 'DIONYSUS'],
      4: ['HEPHAESTUS', 'NIKE'],
    },
  },
  POSEIDON: {
    id: 'POSEIDON',
    realm: 'ATLANTIS',
    accentHex: '#38BDF8',
    secondaryHex: '#0EA5E9',
    ...POSEIDON_STATS,
    modifiers: buildGodModifiers(POSEIDON_STATS),
    minorGodChoices: {
      2: ['HERMES', 'ARES'],
      3: ['APOLLO', 'ARTEMIS'],
      4: ['HELIOS', 'HEPHAESTUS'],
    },
  },
  HADES: {
    id: 'HADES',
    realm: 'TARTARUS',
    accentHex: '#F97316',
    secondaryHex: '#B91C1C',
    ...HADES_STATS,
    modifiers: buildGodModifiers(HADES_STATS),
    minorGodChoices: {
      2: ['ARES', 'PERSEPHONE'],
      3: ['ARTEMIS', 'DIONYSUS'],
      4: ['HECATE', 'NIKE'],
    },
  },
  HERA: {
    id: 'HERA',
    realm: 'SKY',
    accentHex: '#C084FC',
    secondaryHex: '#FDE047',
    ...HERA_STATS,
    modifiers: buildGodModifiers(HERA_STATS),
    minorGodChoices: {
      2: ['ATHENA', 'PERSEPHONE'],
      3: ['APHRODITE', 'APOLLO'],
      4: ['NIKE', 'HECATE'],
    },
  },
  DEMETER: {
    id: 'DEMETER',
    realm: 'ELYSIAN_FIELDS',
    accentHex: '#4ADE80',
    secondaryHex: '#EAB308',
    ...DEMETER_STATS,
    modifiers: buildGodModifiers(DEMETER_STATS),
    minorGodChoices: {
      2: ['PERSEPHONE', 'HERMES'],
      3: ['DIONYSUS', 'APHRODITE'],
      4: ['HELIOS', 'HEPHAESTUS'],
    },
  },
  HESTIA: {
    id: 'HESTIA',
    realm: 'GARDEN_OF_HESPERIDES',
    accentHex: '#FB7185',
    secondaryHex: '#F59E0B',
    ...HESTIA_STATS,
    modifiers: buildGodModifiers(HESTIA_STATS),
    minorGodChoices: {
      2: ['ATHENA', 'ARES'],
      3: ['APHRODITE', 'ARTEMIS'],
      4: ['HECATE', 'HELIOS'],
    },
  },
};

export const MajorGodRegistrySchema = z.record(
  MajorGodIdSchema,
  MajorGodDefinitionSchema
);

export const MAJOR_GOD_REGISTRY: Record<MajorGodId, MajorGodDefinition> =
  MajorGodRegistrySchema.parse(RAW_MAJOR_GODS);

export const ALL_MAJOR_GODS: MajorGodDefinition[] =
  Object.values(MAJOR_GOD_REGISTRY);

export function parseMajorGodId(value: string): MajorGodId | null {
  const result = MajorGodIdSchema.safeParse(value);
  return result.success ? result.data : null;
}
