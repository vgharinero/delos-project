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

export const realmEnum = pgEnum('realm_type', [
  'OLYMPUS',
  'ATLANTIS',
  'TARTARUS',
  'SKY',
  'ELYSIAN_FIELDS',
  'GARDEN_OF_HESPERIDES',
]);

export const godEnum = pgEnum('god_type', [
  'ZEUS',
  'POSEIDON',
  'HADES',
  'HERA',
  'DEMETER',
  'HESTIA',
]);

export const buildingTypeEnum = pgEnum('building_type', [
  'LUMBER_MILL',
  'STONE_QUARRY',
  'GRAIN_FARM',
  'GOLD_MINE',
  'AGORA',
  'TEMPLE',
  'AMPHITHEATER',
  'WAREHOUSE',
  'BARRACKS',
  'SHIPYARD',
]);

export const poiTypeEnum = pgEnum('poi_type', [
  'MONSTER_LAIR',
  'BARBARIAN_CAMP',
  'SACRED_SHRINE',
  'ANCIENT_RUINS',
]);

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
  nightTruceEnabled: boolean('night_truce_enabled').notNull().default(true),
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
  god: godEnum('god').notNull(),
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
    realm: realmEnum('realm').notNull(),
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
    type: buildingTypeEnum('type').notNull(),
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
    buildingType: buildingTypeEnum('building_type').notNull(),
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
    realm: realmEnum('realm').notNull(),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    type: poiTypeEnum('type').notNull(),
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

export type RealmType = (typeof realmEnum.enumValues)[number];
export type GodType = (typeof godEnum.enumValues)[number];
export type BuildingType = (typeof buildingTypeEnum.enumValues)[number];
export type PoiType = (typeof poiTypeEnum.enumValues)[number];
export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type LocaleType = (typeof localeEnum.enumValues)[number];
