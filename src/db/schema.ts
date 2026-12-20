import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  BuildingId,
  DevotionId,
  DivinePowerId,
  EraNumber,
  MajorGodId,
  MinorGodId,
  NightTruceMode,
  PoiId,
  RealmId,
  TechId,
} from '@/lib/game/registries';

export const userRoleEnum = pgEnum('user_role', ['ADMIN', 'PLAYER']);
export const localeEnum = pgEnum('locale_type', ['en', 'es']);

export const serverConfig = pgTable('server_config', {
  id: text('id').primaryKey().default('default'),
  universeName: text('universe_name').notNull(),
  mapSeed: text('map_seed').notNull(),
  resourceSpeed: doublePrecision('resource_speed').notNull().default(1),
  buildSpeed: doublePrecision('build_speed').notNull().default(1),
  fleetSpeed: doublePrecision('fleet_speed').notNull().default(1),
  pveDensity: text('pve_density').notNull().default('normal'),
  nightTruceEnabled: boolean('night_truce_enabled').notNull().default(false),
  nightTruceMode: text('night_truce_mode')
    .$type<NightTruceMode>()
    .notNull()
    .default('OFF'),
  nightTruceStartHour: integer('night_truce_start_hour').notNull().default(0),
  nightTruceEndHour: integer('night_truce_end_hour').notNull().default(7),
  initializedAt: timestamp('initialized_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRoleEnum('role').notNull().default('PLAYER'),
  god: text('god').$type<MajorGodId>().notNull(),
  ambrosia: integer('ambrosia').notNull().default(50),
  preferredLocale: localeEnum('preferred_locale').notNull().default('en'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)]
);

export const polises = pgTable(
  'polises',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isCapital: boolean('is_capital').notNull().default(false),
    realm: text('realm').$type<RealmId>().notNull(),
    era: integer('era').$type<EraNumber>().notNull().default(1),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    wood: integer('wood').notNull().default(500),
    woodFraction: doublePrecision('wood_fraction').notNull().default(0),
    stone: integer('stone').notNull().default(400),
    stoneFraction: doublePrecision('stone_fraction').notNull().default(0),
    grain: integer('grain').notNull().default(500),
    grainFraction: doublePrecision('grain_fraction').notNull().default(0),
    gold: integer('gold').notNull().default(150),
    goldFraction: doublePrecision('gold_fraction').notNull().default(0),
    faith: integer('faith').notNull().default(20),
    faithFraction: doublePrecision('faith_fraction').notNull().default(0),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('polises_realm_q_r_uidx').on(table.realm, table.q, table.r),
    index('polises_user_id_idx').on(table.userId),
  ]
);

export const buildings = pgTable(
  'buildings',
  {
    id: text('id').primaryKey(),
    polisId: text('polis_id')
      .notNull()
      .references(() => polises.id, { onDelete: 'cascade' }),
    type: text('type').$type<BuildingId>().notNull(),
    level: integer('level').notNull().default(0),
  },
  (table) => [
    uniqueIndex('buildings_polis_type_uidx').on(table.polisId, table.type),
    index('buildings_polis_id_idx').on(table.polisId),
  ]
);

export const buildingQueues = pgTable(
  'building_queues',
  {
    id: text('id').primaryKey(),
    polisId: text('polis_id')
      .notNull()
      .references(() => polises.id, { onDelete: 'cascade' }),
    buildingType: text('building_type').$type<BuildingId>().notNull(),
    targetLevel: integer('target_level').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    completesAt: timestamp('completes_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('building_queues_polis_id_idx').on(table.polisId)]
);

export const worldPois = pgTable(
  'world_pois',
  {
    id: text('id').primaryKey(),
    realm: text('realm').$type<RealmId>().notNull(),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    type: text('type').$type<PoiId>().notNull(),
    nameKey: text('name_key').notNull(),
    tier: integer('tier').notNull().default(1),
    power: integer('power').notNull().default(100),
    rewardWood: integer('reward_wood').notNull().default(0),
    rewardStone: integer('reward_stone').notNull().default(0),
    rewardGrain: integer('reward_grain').notNull().default(0),
    rewardGold: integer('reward_gold').notNull().default(0),
    rewardAmbrosia: integer('reward_ambrosia').notNull().default(0),
    respawnsAt: timestamp('respawns_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('world_pois_realm_q_r_uidx').on(table.realm, table.q, table.r),
    index('world_pois_realm_idx').on(table.realm),
  ]
);

export type ResearchTrack = 'science' | 'devotion';

export const userMinorGods = pgTable(
  'user_minor_gods',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    era: integer('era').$type<2 | 3 | 4>().notNull(),
    minorGodId: text('minor_god_id').$type<MinorGodId>().notNull(),
    chosenAt: timestamp('chosen_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('user_minor_gods_user_era_uidx').on(table.userId, table.era),
    index('user_minor_gods_user_id_idx').on(table.userId),
  ]
);

export const userTechs = pgTable(
  'user_techs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    techId: text('tech_id').$type<TechId>().notNull(),
    level: integer('level').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('user_techs_user_tech_uidx').on(table.userId, table.techId),
    index('user_techs_user_id_idx').on(table.userId),
  ]
);

export const userDevotions = pgTable(
  'user_devotions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    devotionId: text('devotion_id').$type<DevotionId>().notNull(),
    level: integer('level').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('user_devotions_user_devotion_uidx').on(
      table.userId,
      table.devotionId
    ),
    index('user_devotions_user_id_idx').on(table.userId),
  ]
);

export const researchQueues = pgTable(
  'research_queues',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    polisId: text('polis_id')
      .notNull()
      .references(() => polises.id, { onDelete: 'cascade' }),
    track: text('track').$type<ResearchTrack>().notNull(),
    targetId: text('target_id').notNull(),
    targetLevel: integer('target_level').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    completesAt: timestamp('completes_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex('research_queues_user_track_uidx').on(table.userId, table.track),
    index('research_queues_user_id_idx').on(table.userId),
  ]
);

export const activeDivinePowers = pgTable(
  'active_divine_powers',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    polisId: text('polis_id').references(() => polises.id, {
      onDelete: 'cascade',
    }),
    powerId: text('power_id').$type<DivinePowerId>().notNull(),
    startedAt: timestamp('started_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('active_divine_powers_user_id_idx').on(table.userId),
    index('active_divine_powers_polis_id_idx').on(table.polisId),
  ]
);

export const divinePowerCooldowns = pgTable(
  'divine_power_cooldowns',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    powerId: text('power_id').$type<DivinePowerId>().notNull(),
    readyAt: timestamp('ready_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex('divine_power_cooldowns_user_power_uidx').on(
      table.userId,
      table.powerId
    ),
    index('divine_power_cooldowns_user_id_idx').on(table.userId),
  ]
);

export type RealmType = RealmId;
export type GodType = MajorGodId;
export type BuildingType = BuildingId;
export type PoiType = PoiId;
export type {
  DevotionId,
  DivinePowerId,
  EraNumber,
  MinorGodId,
  NightTruceMode,
  TechId,
};
export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type LocaleType = (typeof localeEnum.enumValues)[number];
