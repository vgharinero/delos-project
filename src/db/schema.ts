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
  marketMinRatio: doublePrecision('market_min_ratio').notNull().default(0.5),
  marketMaxRatio: doublePrecision('market_max_ratio').notNull().default(2.0),
  npcDailyCapPerMarketLevel: integer('npc_daily_cap_per_market_level')
    .notNull()
    .default(500),
  antiPushingMaxDailyGift: integer('anti_pushing_max_daily_gift')
    .notNull()
    .default(2000),
  universeMode: text('universe_mode')
    .$type<UniverseMode>()
    .notNull()
    .default('CONTINUOUS'),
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
  equippedFrame: text('equipped_frame'),
  equippedTitle: text('equipped_title'),
  equippedTheme: text('equipped_theme'),
  glory: integer('glory').notNull().default(0),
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
    skinId: text('skin_id'),
    notes: text('notes').notNull().default(''),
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
  | 'RETURN'
  | 'TRADE'
  | 'TRANSPORT'
  | 'GARRISON'
  | 'CAPTURE_TERRITORY'
  | 'ATTACK_SAC'
  | 'DEFEND_SAC'
  | 'ATTACK_TITAN';
export type UniverseMode = 'CONTINUOUS' | 'SEASON';
export type ForumCategory =
  | 'ANNOUNCEMENTS'
  | 'DIPLOMACY'
  | 'HALL_OF_BATTLES'
  | 'MARKET'
  | 'TAVERN'
  | 'ALLIANCE_PRIVATE';
export type TitanKey = 'kronos' | 'typhon' | 'atlas';
export type TitanStatus = 'ANNOUNCED' | 'ACTIVE' | 'DEFEATED' | 'EXPIRED';
export type TerritoryType = 'SACRED_SHRINE' | 'REALM_BASTION';
export type AllianceRole = 'FOUNDER' | 'LEADER' | 'OFFICER' | 'MEMBER';
export type AllianceApplicationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';
export type DiplomacyStatus = 'ALLY' | 'NAP' | 'WAR';
export type SacMissionType = 'ATTACK_SAC' | 'DEFEND_SAC';
export type SacTargetType = 'territory' | 'polis';
export type SacGroupStatus = 'OPEN' | 'RESOLVED' | 'CANCELLED';
export type MarketOfferStatus = 'OPEN' | 'ACCEPTED' | 'CANCELLED' | 'EXPIRED';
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
    sacGroupId: text('sac_group_id'),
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
    index('expeditions_sac_group_id_idx').on(table.sacGroupId),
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

export const alliances = pgTable(
  'alliances',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull().unique(),
    tag: text('tag').notNull().unique(),
    descriptionMd: text('description_md').notNull().default(''),
    bannerKey: text('banner_key').notNull().default('default'),
    founderUserId: text('founder_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    treasuryWood: integer('treasury_wood').notNull().default(0),
    treasuryStone: integer('treasury_stone').notNull().default(0),
    treasuryGrain: integer('treasury_grain').notNull().default(0),
    treasuryGold: integer('treasury_gold').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('alliances_founder_user_id_idx').on(table.founderUserId)]
);

export const allianceMembers = pgTable(
  'alliance_members',
  {
    id: text('id').primaryKey(),
    allianceId: text('alliance_id')
      .notNull()
      .references(() => alliances.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<AllianceRole>().notNull().default('MEMBER'),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('alliance_members_alliance_id_idx').on(table.allianceId)]
);

export const allianceApplications = pgTable(
  'alliance_applications',
  {
    id: text('id').primaryKey(),
    allianceId: text('alliance_id')
      .notNull()
      .references(() => alliances.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    message: text('message').notNull().default(''),
    status: text('status')
      .$type<AllianceApplicationStatus>()
      .notNull()
      .default('PENDING'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('alliance_applications_alliance_user_uidx').on(
      table.allianceId,
      table.userId
    ),
    index('alliance_applications_alliance_id_idx').on(table.allianceId),
  ]
);

export const allianceDiplomacy = pgTable(
  'alliance_diplomacy',
  {
    id: text('id').primaryKey(),
    allianceAId: text('alliance_a_id')
      .notNull()
      .references(() => alliances.id, { onDelete: 'cascade' }),
    allianceBId: text('alliance_b_id')
      .notNull()
      .references(() => alliances.id, { onDelete: 'cascade' }),
    status: text('status').$type<DiplomacyStatus>().notNull(),
    declaredByAllianceId: text('declared_by_alliance_id')
      .notNull()
      .references(() => alliances.id, { onDelete: 'cascade' }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('alliance_diplomacy_pair_uidx').on(
      table.allianceAId,
      table.allianceBId
    ),
  ]
);

export const worldTerritories = pgTable(
  'world_territories',
  {
    id: text('id').primaryKey(),
    realm: text('realm').$type<RealmId>().notNull(),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    type: text('type').$type<TerritoryType>().notNull(),
    nameKey: text('name_key').notNull(),
    ownerUserId: text('owner_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    ownerAllianceId: text('owner_alliance_id').references(() => alliances.id, {
      onDelete: 'set null',
    }),
    defensiveDoctrine: text('defensive_doctrine')
      .$type<DoctrineId>()
      .notNull()
      .default('PHALANX'),
    bonusJson: text('bonus_json').notNull().default('{}'),
    capturedAt: timestamp('captured_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('world_territories_realm_q_r_uidx').on(
      table.realm,
      table.q,
      table.r
    ),
    index('world_territories_realm_idx').on(table.realm),
    index('world_territories_owner_alliance_idx').on(table.ownerAllianceId),
    index('world_territories_owner_user_idx').on(table.ownerUserId),
  ]
);

export const territoryGarrisons = pgTable(
  'territory_garrisons',
  {
    id: text('id').primaryKey(),
    territoryId: text('territory_id')
      .notNull()
      .references(() => worldTerritories.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    unitId: text('unit_id').$type<UnitId>().notNull(),
    count: integer('count').notNull().default(0),
  },
  (table) => [
    uniqueIndex('territory_garrisons_territory_user_unit_uidx').on(
      table.territoryId,
      table.userId,
      table.unitId
    ),
    index('territory_garrisons_territory_id_idx').on(table.territoryId),
  ]
);

export const sacGroups = pgTable(
  'sac_groups',
  {
    id: text('id').primaryKey(),
    allianceId: text('alliance_id')
      .notNull()
      .references(() => alliances.id, { onDelete: 'cascade' }),
    creatorUserId: text('creator_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    missionType: text('mission_type').$type<SacMissionType>().notNull(),
    targetType: text('target_type').$type<SacTargetType>().notNull(),
    targetId: text('target_id').notNull(),
    targetRealm: text('target_realm').$type<RealmId>().notNull(),
    targetQ: integer('target_q').notNull(),
    targetR: integer('target_r').notNull(),
    windowArrivesAt: timestamp('window_arrives_at', {
      withTimezone: true,
    }).notNull(),
    status: text('status').$type<SacGroupStatus>().notNull().default('OPEN'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('sac_groups_alliance_id_idx').on(table.allianceId),
    index('sac_groups_status_window_idx').on(table.status, table.windowArrivesAt),
  ]
);

export const marketOffers = pgTable(
  'market_offers',
  {
    id: text('id').primaryKey(),
    sellerUserId: text('seller_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sellerPolisId: text('seller_polis_id')
      .notNull()
      .references(() => polises.id, { onDelete: 'cascade' }),
    offerResource: text('offer_resource').notNull(),
    offerAmount: integer('offer_amount').notNull(),
    requestResource: text('request_resource').notNull(),
    requestAmount: integer('request_amount').notNull(),
    status: text('status').$type<MarketOfferStatus>().notNull().default('OPEN'),
    acceptedByUserId: text('accepted_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    acceptedPolisId: text('accepted_polis_id').references(() => polises.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('market_offers_status_expires_idx').on(table.status, table.expiresAt),
    index('market_offers_seller_user_id_idx').on(table.sellerUserId),
  ]
);

export const marketNpcUsage = pgTable(
  'market_npc_usage',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    dayKey: text('day_key').notNull(),
    amountUsed: integer('amount_used').notNull().default(0),
  },
  (table) => [
    uniqueIndex('market_npc_usage_user_day_uidx').on(
      table.userId,
      table.dayKey
    ),
  ]
);

export const transferLedger = pgTable(
  'transfer_ledger',
  {
    id: text('id').primaryKey(),
    senderUserId: text('sender_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    receiverUserId: text('receiver_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    dayKey: text('day_key').notNull(),
    amountValue: integer('amount_value').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('transfer_ledger_sender_receiver_day_idx').on(
      table.senderUserId,
      table.receiverUserId,
      table.dayKey
    ),
  ]
);

export const forumThreads = pgTable(
  'forum_threads',
  {
    id: text('id').primaryKey(),
    category: text('category').$type<ForumCategory>().notNull(),
    allianceId: text('alliance_id').references(() => alliances.id, {
      onDelete: 'cascade',
    }),
    authorUserId: text('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    pinned: boolean('pinned').notNull().default(false),
    locked: boolean('locked').notNull().default(false),
    hidden: boolean('hidden').notNull().default(false),
    replyCount: integer('reply_count').notNull().default(0),
    lastPostAt: timestamp('last_post_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('forum_threads_category_last_post_idx').on(
      table.category,
      table.lastPostAt
    ),
    index('forum_threads_alliance_last_post_idx').on(
      table.allianceId,
      table.lastPostAt
    ),
    index('forum_threads_author_user_id_idx').on(table.authorUserId),
  ]
);

export const forumPosts = pgTable(
  'forum_posts',
  {
    id: text('id').primaryKey(),
    threadId: text('thread_id')
      .notNull()
      .references(() => forumThreads.id, { onDelete: 'cascade' }),
    authorUserId: text('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bodyMd: text('body_md').notNull(),
    embedsJson: text('embeds_json')
      .notNull()
      .default('{"reports":[],"espionage":[],"coords":[]}'),
    hidden: boolean('hidden').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('forum_posts_thread_created_idx').on(table.threadId, table.createdAt),
    index('forum_posts_author_user_id_idx').on(table.authorUserId),
  ]
);

export const worldTitans = pgTable(
  'world_titans',
  {
    id: text('id').primaryKey(),
    titanKey: text('titan_key').$type<TitanKey>().notNull(),
    realm: text('realm').$type<RealmId>().notNull(),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    maxHp: integer('max_hp').notNull(),
    currentHp: integer('current_hp').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: text('status').$type<TitanStatus>().notNull().default('ANNOUNCED'),
    rewardsDistributedAt: timestamp('rewards_distributed_at', {
      withTimezone: true,
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('world_titans_status_window_idx').on(
      table.status,
      table.startsAt,
      table.endsAt
    ),
    index('world_titans_realm_status_idx').on(table.realm, table.status),
  ]
);

export const titanContributions = pgTable(
  'titan_contributions',
  {
    id: text('id').primaryKey(),
    titanId: text('titan_id')
      .notNull()
      .references(() => worldTitans.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    allianceId: text('alliance_id').references(() => alliances.id, {
      onDelete: 'set null',
    }),
    damage: integer('damage').notNull().default(0),
    attacksCount: integer('attacks_count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('titan_contributions_titan_user_uidx').on(
      table.titanId,
      table.userId
    ),
    index('titan_contributions_titan_damage_idx').on(
      table.titanId,
      table.damage
    ),
  ]
);

export const titanRewardsClaimed = pgTable(
  'titan_rewards_claimed',
  {
    id: text('id').primaryKey(),
    titanId: text('titan_id')
      .notNull()
      .references(() => worldTitans.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    relicsAwarded: integer('relics_awarded').notNull().default(0),
    ambrosiaAwarded: integer('ambrosia_awarded').notNull().default(0),
    titleUnlocked: text('title_unlocked'),
    claimedAt: timestamp('claimed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('titan_rewards_claimed_titan_user_uidx').on(
      table.titanId,
      table.userId
    ),
    index('titan_rewards_claimed_user_id_idx').on(table.userId),
  ]
);

export const userCosmetics = pgTable(
  'user_cosmetics',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    cosmeticId: text('cosmetic_id').notNull(),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('user_cosmetics_user_cosmetic_uidx').on(
      table.userId,
      table.cosmeticId
    ),
    index('user_cosmetics_user_id_idx').on(table.userId),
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
