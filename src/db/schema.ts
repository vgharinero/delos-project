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
  DefenseId,
  DevotionId,
  DivinePowerId,
  DoctrineId,
  EraNumber,
  MajorGodId,
  MinorGodId,
  NightTruceMode,
  PoiId,
  RealmId,
  TechId,
  UnitId,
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
  newbieProtectionEnabled: boolean('newbie_protection_enabled')
    .notNull()
    .default(true),
  newbieProtectionMaxPoints: integer('newbie_protection_max_points')
    .notNull()
    .default(500),
  newbieProtectionRatio: doublePrecision('newbie_protection_ratio')
    .notNull()
    .default(0.2),
  antiBashingEnabled: boolean('anti_bashing_enabled').notNull().default(true),
  antiBashingMaxAttacksPerDay: integer('anti_bashing_max_attacks_per_day')
    .notNull()
    .default(6),
  basePolisCap: integer('base_polis_cap').notNull().default(2),
  maxPolisCap: integer('max_polis_cap').notNull().default(8),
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
  relics: integer('relics').notNull().default(0),
  preferredLocale: localeEnum('preferred_locale').notNull().default('en'),
  newbieProtectionBrokenAt: timestamp('newbie_protection_broken_at', {
    withTimezone: true,
  }),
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
    defensiveDoctrine: text('defensive_doctrine')
      .$type<DoctrineId>()
      .notNull()
      .default('PHALANX'),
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

export type UnitQueueKind = 'unit' | 'defense';
export type ExpeditionTargetType = 'poi' | 'polis' | 'territory' | 'hex';
export type ExpeditionMissionType =
  | 'ATTACK_PVE'
  | 'EXPLORE_RUINS'
  | 'ATTACK_PVP'
  | 'RAID_PVP'
  | 'SPY'
  | 'COLONIZE'
  | 'DEPLOY'
  | 'INTERCEPT'
  | 'RETURN';
export type ExpeditionStatus = 'OUTBOUND' | 'RETURNING' | 'COMPLETED' | 'RECALLED';
export type CombatWinner = 'attacker' | 'defender' | 'draw';

export const polisUnits = pgTable(
  'polis_units',
  {
    id: text('id').primaryKey(),
    polisId: text('polis_id')
      .notNull()
      .references(() => polises.id, { onDelete: 'cascade' }),
    unitId: text('unit_id').$type<UnitId>().notNull(),
    count: integer('count').notNull().default(0),
  },
  (table) => [
    uniqueIndex('polis_units_polis_unit_uidx').on(table.polisId, table.unitId),
    index('polis_units_polis_id_idx').on(table.polisId),
  ]
);

export const polisDefenses = pgTable(
  'polis_defenses',
  {
    id: text('id').primaryKey(),
    polisId: text('polis_id')
      .notNull()
      .references(() => polises.id, { onDelete: 'cascade' }),
    defenseId: text('defense_id').$type<DefenseId>().notNull(),
    count: integer('count').notNull().default(0),
  },
  (table) => [
    uniqueIndex('polis_defenses_polis_defense_uidx').on(
      table.polisId,
      table.defenseId
    ),
    index('polis_defenses_polis_id_idx').on(table.polisId),
  ]
);

export const unitQueues = pgTable(
  'unit_queues',
  {
    id: text('id').primaryKey(),
    polisId: text('polis_id')
      .notNull()
      .references(() => polises.id, { onDelete: 'cascade' }),
    queueKind: text('queue_kind').$type<UnitQueueKind>().notNull(),
    buildingId: text('building_id').$type<BuildingId>().notNull(),
    entityId: text('entity_id').notNull(),
    quantity: integer('quantity').notNull(),
    completedCount: integer('completed_count').notNull().default(0),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    unitDurationSeconds: integer('unit_duration_seconds').notNull(),
    completesAt: timestamp('completes_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('unit_queues_polis_id_idx').on(table.polisId)]
);

export const expeditions = pgTable(
  'expeditions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    originPolisId: text('origin_polis_id')
      .notNull()
      .references(() => polises.id, { onDelete: 'cascade' }),
    originRealm: text('origin_realm').$type<RealmId>().notNull(),
    targetRealm: text('target_realm').$type<RealmId>().notNull(),
    targetQ: integer('target_q').notNull(),
    targetR: integer('target_r').notNull(),
    targetType: text('target_type').$type<ExpeditionTargetType>().notNull(),
    targetId: text('target_id'),
    targetExpeditionId: text('target_expedition_id'),
    interceptHexJson: text('intercept_hex_json'),
    missionType: text('mission_type').$type<ExpeditionMissionType>().notNull(),
    doctrine: text('doctrine').$type<DoctrineId>().notNull(),
    isNaval: boolean('is_naval').notNull().default(false),
    pathJson: text('path_json').notNull(),
    departedAt: timestamp('departed_at', { withTimezone: true }).notNull(),
    arrivesAt: timestamp('arrives_at', { withTimezone: true }).notNull(),
    returnAt: timestamp('return_at', { withTimezone: true }),
    unitsJson: text('units_json').notNull(),
    cargoJson: text('cargo_json').notNull().default('{}'),
    grainSpent: integer('grain_spent').notNull().default(0),
    status: text('status').$type<ExpeditionStatus>().notNull().default('OUTBOUND'),
    reportId: text('report_id'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('expeditions_user_id_idx').on(table.userId),
    index('expeditions_origin_polis_id_idx').on(table.originPolisId),
    index('expeditions_status_arrives_idx').on(table.status, table.arrivesAt),
    index('expeditions_target_realm_status_idx').on(
      table.targetRealm,
      table.status
    ),
  ]
);

export const combatReports = pgTable(
  'combat_reports',
  {
    id: text('id').primaryKey(),
    seed: text('seed').notNull(),
    attackerUserId: text('attacker_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    attackerPolisId: text('attacker_polis_id').references(() => polises.id, {
      onDelete: 'set null',
    }),
    defenderUserId: text('defender_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    defenderPolisId: text('defender_polis_id').references(() => polises.id, {
      onDelete: 'set null',
    }),
    targetRealm: text('target_realm').$type<RealmId>().notNull(),
    targetQ: integer('target_q').notNull(),
    targetR: integer('target_r').notNull(),
    targetType: text('target_type').$type<ExpeditionTargetType>().notNull(),
    targetNameKey: text('target_name_key').notNull(),
    missionType: text('mission_type').$type<ExpeditionMissionType>().notNull(),
    winner: text('winner').$type<CombatWinner>().notNull(),
    attackerDoctrine: text('attacker_doctrine').$type<DoctrineId>().notNull(),
    defenderDoctrine: text('defender_doctrine').$type<DoctrineId>().notNull(),
    terrain: text('terrain').notNull(),
    isNaval: boolean('is_naval').notNull().default(false),
    summaryJson: text('summary_json').notNull(),
    shareToken: text('share_token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('combat_reports_attacker_user_id_idx').on(table.attackerUserId),
    index('combat_reports_defender_user_id_idx').on(table.defenderUserId),
  ]
);

export const espionageReports = pgTable(
  'espionage_reports',
  {
    id: text('id').primaryKey(),
    attackerUserId: text('attacker_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    attackerPolisId: text('attacker_polis_id').references(() => polises.id, {
      onDelete: 'set null',
    }),
    defenderUserId: text('defender_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    defenderPolisId: text('defender_polis_id').references(() => polises.id, {
      onDelete: 'set null',
    }),
    targetRealm: text('target_realm').$type<RealmId>().notNull(),
    targetQ: integer('target_q').notNull(),
    targetR: integer('target_r').notNull(),
    success: boolean('success').notNull(),
    intelTier: integer('intel_tier').notNull().default(0),
    doctrineRevealed: boolean('doctrine_revealed').notNull().default(false),
    payloadJson: text('payload_json').notNull(),
    scoutsLost: integer('scouts_lost').notNull().default(0),
    shareToken: text('share_token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('espionage_reports_attacker_user_id_idx').on(table.attackerUserId),
    index('espionage_reports_defender_user_id_idx').on(table.defenderUserId),
  ]
);

export type RealmType = RealmId;
export type GodType = MajorGodId;
export type BuildingType = BuildingId;
export type PoiType = PoiId;
export type {
  DefenseId,
  DevotionId,
  DivinePowerId,
  DoctrineId,
  EraNumber,
  MinorGodId,
  NightTruceMode,
  TechId,
  UnitId,
};
export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type LocaleType = (typeof localeEnum.enumValues)[number];
