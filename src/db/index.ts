import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { Pool } from 'pg';
import * as schema from './schema';

export type DelosDatabase =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

type DbState = {
  db: DelosDatabase;
  executeRaw: (sql: string) => Promise<void>;
  initPromise: Promise<void> | null;
};

const globalForDb = globalThis as unknown as {
  __delosDbState?: DbState;
};

function createDbState(): DbState {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (
    databaseUrl &&
    (databaseUrl.startsWith('postgres://') ||
      databaseUrl.startsWith('postgresql://'))
  ) {
    const pool = new Pool({ connectionString: databaseUrl });
    const db = drizzlePg(pool, { schema });
    return {
      db,
      executeRaw: async (sql: string) => {
        await pool.query(sql);
      },
      initPromise: null,
    };
  }

  const dataDir =
    process.env.PGLITE_DATA_DIR?.trim() ||
    path.join(process.cwd(), '.data', 'delos-db');
  fs.mkdirSync(path.dirname(dataDir), { recursive: true });

  const client = new PGlite(dataDir);
  const db = drizzlePglite(client, { schema });

  return {
    db,
    executeRaw: async (sql: string) => {
      await client.exec(sql);
    },
    initPromise: null,
  };
}

function getDbState(): DbState {
  if (!globalForDb.__delosDbState) {
    globalForDb.__delosDbState = createDbState();
  }
  return globalForDb.__delosDbState;
}

export const BOOTSTRAP_DDL = `
DO $$ BEGIN
  CREATE TYPE "user_role" AS ENUM ('ADMIN', 'PLAYER');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "locale_type" AS ENUM ('en', 'es');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "server_config" (
  "id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
  "universe_name" text NOT NULL,
  "map_seed" text NOT NULL,
  "resource_speed" double precision DEFAULT 1 NOT NULL,
  "build_speed" double precision DEFAULT 1 NOT NULL,
  "fleet_speed" double precision DEFAULT 1 NOT NULL,
  "pve_density" text DEFAULT 'normal' NOT NULL,
  "night_truce_enabled" boolean DEFAULT false NOT NULL,
  "night_truce_mode" text DEFAULT 'OFF' NOT NULL,
  "night_truce_start_hour" integer DEFAULT 0 NOT NULL,
  "night_truce_end_hour" integer DEFAULT 7 NOT NULL,
  "newbie_protection_enabled" boolean DEFAULT true NOT NULL,
  "newbie_protection_max_points" integer DEFAULT 500 NOT NULL,
  "newbie_protection_ratio" double precision DEFAULT 0.2 NOT NULL,
  "anti_bashing_enabled" boolean DEFAULT true NOT NULL,
  "anti_bashing_max_attacks_per_day" integer DEFAULT 6 NOT NULL,
  "base_polis_cap" integer DEFAULT 2 NOT NULL,
  "max_polis_cap" integer DEFAULT 8 NOT NULL,
  "market_min_ratio" double precision DEFAULT 0.5 NOT NULL,
  "market_max_ratio" double precision DEFAULT 2.0 NOT NULL,
  "npc_daily_cap_per_market_level" integer DEFAULT 500 NOT NULL,
  "anti_pushing_max_daily_gift" integer DEFAULT 2000 NOT NULL,
  "universe_mode" text DEFAULT 'CONTINUOUS' NOT NULL,
  "initialized_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "users" (
  "id" text PRIMARY KEY NOT NULL,
  "username" text NOT NULL UNIQUE,
  "email" text NOT NULL UNIQUE,
  "password_hash" text NOT NULL,
  "role" "user_role" DEFAULT 'PLAYER' NOT NULL,
  "god" text NOT NULL,
  "ambrosia" integer DEFAULT 50 NOT NULL,
  "relics" integer DEFAULT 0 NOT NULL,
  "equipped_frame" text,
  "equipped_title" text,
  "equipped_theme" text,
  "glory" integer DEFAULT 0 NOT NULL,
  "preferred_locale" "locale_type" DEFAULT 'en' NOT NULL,
  "newbie_protection_broken_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "sessions_user_id_idx" ON "sessions" ("user_id");

CREATE TABLE IF NOT EXISTS "polises" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "is_capital" boolean DEFAULT false NOT NULL,
  "realm" text NOT NULL,
  "era" integer DEFAULT 1 NOT NULL,
  "defensive_doctrine" text DEFAULT 'PHALANX' NOT NULL,
  "skin_id" text,
  "notes" text DEFAULT '' NOT NULL,
  "q" integer NOT NULL,
  "r" integer NOT NULL,
  "wood" integer DEFAULT 500 NOT NULL,
  "wood_fraction" double precision DEFAULT 0 NOT NULL,
  "stone" integer DEFAULT 400 NOT NULL,
  "stone_fraction" double precision DEFAULT 0 NOT NULL,
  "grain" integer DEFAULT 500 NOT NULL,
  "grain_fraction" double precision DEFAULT 0 NOT NULL,
  "gold" integer DEFAULT 150 NOT NULL,
  "gold_fraction" double precision DEFAULT 0 NOT NULL,
  "faith" integer DEFAULT 20 NOT NULL,
  "faith_fraction" double precision DEFAULT 0 NOT NULL,
  "last_synced_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "polises_realm_q_r_uidx" ON "polises" ("realm", "q", "r");
CREATE INDEX IF NOT EXISTS "polises_user_id_idx" ON "polises" ("user_id");

CREATE TABLE IF NOT EXISTS "buildings" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "type" text NOT NULL,
  "level" integer DEFAULT 0 NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "buildings_polis_type_uidx" ON "buildings" ("polis_id", "type");
CREATE INDEX IF NOT EXISTS "buildings_polis_id_idx" ON "buildings" ("polis_id");

CREATE TABLE IF NOT EXISTS "building_queues" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "building_type" text NOT NULL,
  "target_level" integer NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "completes_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "building_queues_polis_id_idx" ON "building_queues" ("polis_id");

CREATE TABLE IF NOT EXISTS "world_pois" (
  "id" text PRIMARY KEY NOT NULL,
  "realm" text NOT NULL,
  "q" integer NOT NULL,
  "r" integer NOT NULL,
  "type" text NOT NULL,
  "name_key" text NOT NULL,
  "tier" integer DEFAULT 1 NOT NULL,
  "power" integer DEFAULT 100 NOT NULL,
  "reward_wood" integer DEFAULT 0 NOT NULL,
  "reward_stone" integer DEFAULT 0 NOT NULL,
  "reward_grain" integer DEFAULT 0 NOT NULL,
  "reward_gold" integer DEFAULT 0 NOT NULL,
  "reward_ambrosia" integer DEFAULT 0 NOT NULL,
  "respawns_at" timestamp with time zone
);
CREATE UNIQUE INDEX IF NOT EXISTS "world_pois_realm_q_r_uidx" ON "world_pois" ("realm", "q", "r");
CREATE INDEX IF NOT EXISTS "world_pois_realm_idx" ON "world_pois" ("realm");

CREATE TABLE IF NOT EXISTS "user_minor_gods" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "era" integer NOT NULL,
  "minor_god_id" text NOT NULL,
  "chosen_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_minor_gods_user_era_uidx" ON "user_minor_gods" ("user_id", "era");
CREATE INDEX IF NOT EXISTS "user_minor_gods_user_id_idx" ON "user_minor_gods" ("user_id");

CREATE TABLE IF NOT EXISTS "user_techs" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "tech_id" text NOT NULL,
  "level" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_techs_user_tech_uidx" ON "user_techs" ("user_id", "tech_id");
CREATE INDEX IF NOT EXISTS "user_techs_user_id_idx" ON "user_techs" ("user_id");

CREATE TABLE IF NOT EXISTS "user_devotions" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "devotion_id" text NOT NULL,
  "level" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_devotions_user_devotion_uidx" ON "user_devotions" ("user_id", "devotion_id");
CREATE INDEX IF NOT EXISTS "user_devotions_user_id_idx" ON "user_devotions" ("user_id");

CREATE TABLE IF NOT EXISTS "research_queues" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "track" text NOT NULL,
  "target_id" text NOT NULL,
  "target_level" integer NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "completes_at" timestamp with time zone NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "research_queues_user_track_uidx" ON "research_queues" ("user_id", "track");
CREATE INDEX IF NOT EXISTS "research_queues_user_id_idx" ON "research_queues" ("user_id");

CREATE TABLE IF NOT EXISTS "active_divine_powers" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "polis_id" text REFERENCES "polises"("id") ON DELETE CASCADE,
  "power_id" text NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "active_divine_powers_user_id_idx" ON "active_divine_powers" ("user_id");
CREATE INDEX IF NOT EXISTS "active_divine_powers_polis_id_idx" ON "active_divine_powers" ("polis_id");

CREATE TABLE IF NOT EXISTS "divine_power_cooldowns" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "power_id" text NOT NULL,
  "ready_at" timestamp with time zone NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "divine_power_cooldowns_user_power_uidx" ON "divine_power_cooldowns" ("user_id", "power_id");
CREATE INDEX IF NOT EXISTS "divine_power_cooldowns_user_id_idx" ON "divine_power_cooldowns" ("user_id");

CREATE TABLE IF NOT EXISTS "polis_units" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "unit_id" text NOT NULL,
  "count" integer DEFAULT 0 NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "polis_units_polis_unit_uidx" ON "polis_units" ("polis_id", "unit_id");
CREATE INDEX IF NOT EXISTS "polis_units_polis_id_idx" ON "polis_units" ("polis_id");

CREATE TABLE IF NOT EXISTS "polis_defenses" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "defense_id" text NOT NULL,
  "count" integer DEFAULT 0 NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "polis_defenses_polis_defense_uidx" ON "polis_defenses" ("polis_id", "defense_id");
CREATE INDEX IF NOT EXISTS "polis_defenses_polis_id_idx" ON "polis_defenses" ("polis_id");

CREATE TABLE IF NOT EXISTS "unit_queues" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "queue_kind" text NOT NULL,
  "building_id" text NOT NULL,
  "entity_id" text NOT NULL,
  "quantity" integer NOT NULL,
  "completed_count" integer DEFAULT 0 NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "unit_duration_seconds" integer NOT NULL,
  "completes_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "unit_queues_polis_id_idx" ON "unit_queues" ("polis_id");

CREATE TABLE IF NOT EXISTS "expeditions" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "origin_polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "origin_realm" text NOT NULL,
  "target_realm" text NOT NULL,
  "target_q" integer NOT NULL,
  "target_r" integer NOT NULL,
  "target_type" text NOT NULL,
  "target_id" text,
  "target_expedition_id" text,
  "intercept_hex_json" text,
  "sac_group_id" text,
  "mission_type" text NOT NULL,
  "doctrine" text NOT NULL,
  "is_naval" boolean DEFAULT false NOT NULL,
  "path_json" text NOT NULL,
  "departed_at" timestamp with time zone NOT NULL,
  "arrives_at" timestamp with time zone NOT NULL,
  "return_at" timestamp with time zone,
  "units_json" text NOT NULL,
  "cargo_json" text DEFAULT '{}' NOT NULL,
  "grain_spent" integer DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'OUTBOUND' NOT NULL,
  "report_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "expeditions_user_id_idx" ON "expeditions" ("user_id");
CREATE INDEX IF NOT EXISTS "expeditions_origin_polis_id_idx" ON "expeditions" ("origin_polis_id");
CREATE INDEX IF NOT EXISTS "expeditions_status_arrives_idx" ON "expeditions" ("status", "arrives_at");
CREATE INDEX IF NOT EXISTS "expeditions_target_realm_status_idx" ON "expeditions" ("target_realm", "status");
CREATE INDEX IF NOT EXISTS "expeditions_sac_group_id_idx" ON "expeditions" ("sac_group_id");

CREATE TABLE IF NOT EXISTS "combat_reports" (
  "id" text PRIMARY KEY NOT NULL,
  "seed" text NOT NULL,
  "attacker_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "attacker_polis_id" text REFERENCES "polises"("id") ON DELETE SET NULL,
  "defender_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "defender_polis_id" text REFERENCES "polises"("id") ON DELETE SET NULL,
  "target_realm" text NOT NULL,
  "target_q" integer NOT NULL,
  "target_r" integer NOT NULL,
  "target_type" text NOT NULL,
  "target_name_key" text NOT NULL,
  "mission_type" text NOT NULL,
  "winner" text NOT NULL,
  "attacker_doctrine" text NOT NULL,
  "defender_doctrine" text NOT NULL,
  "terrain" text NOT NULL,
  "is_naval" boolean DEFAULT false NOT NULL,
  "summary_json" text NOT NULL,
  "share_token" text NOT NULL UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "combat_reports_attacker_user_id_idx" ON "combat_reports" ("attacker_user_id");
CREATE INDEX IF NOT EXISTS "combat_reports_defender_user_id_idx" ON "combat_reports" ("defender_user_id");

CREATE TABLE IF NOT EXISTS "espionage_reports" (
  "id" text PRIMARY KEY NOT NULL,
  "attacker_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "attacker_polis_id" text REFERENCES "polises"("id") ON DELETE SET NULL,
  "defender_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "defender_polis_id" text REFERENCES "polises"("id") ON DELETE SET NULL,
  "target_realm" text NOT NULL,
  "target_q" integer NOT NULL,
  "target_r" integer NOT NULL,
  "success" boolean NOT NULL,
  "intel_tier" integer DEFAULT 0 NOT NULL,
  "doctrine_revealed" boolean DEFAULT false NOT NULL,
  "payload_json" text NOT NULL,
  "scouts_lost" integer DEFAULT 0 NOT NULL,
  "share_token" text NOT NULL UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "espionage_reports_attacker_user_id_idx" ON "espionage_reports" ("attacker_user_id");
CREATE INDEX IF NOT EXISTS "espionage_reports_defender_user_id_idx" ON "espionage_reports" ("defender_user_id");

CREATE TABLE IF NOT EXISTS "alliances" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL UNIQUE,
  "tag" text NOT NULL UNIQUE,
  "description_md" text DEFAULT '' NOT NULL,
  "banner_key" text DEFAULT 'default' NOT NULL,
  "founder_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "treasury_wood" integer DEFAULT 0 NOT NULL,
  "treasury_stone" integer DEFAULT 0 NOT NULL,
  "treasury_grain" integer DEFAULT 0 NOT NULL,
  "treasury_gold" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "alliances_founder_user_id_idx" ON "alliances" ("founder_user_id");

CREATE TABLE IF NOT EXISTS "alliance_members" (
  "id" text PRIMARY KEY NOT NULL,
  "alliance_id" text NOT NULL REFERENCES "alliances"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "role" text DEFAULT 'MEMBER' NOT NULL,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "alliance_members_alliance_id_idx" ON "alliance_members" ("alliance_id");

CREATE TABLE IF NOT EXISTS "alliance_applications" (
  "id" text PRIMARY KEY NOT NULL,
  "alliance_id" text NOT NULL REFERENCES "alliances"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "message" text DEFAULT '' NOT NULL,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "alliance_applications_alliance_user_uidx" ON "alliance_applications" ("alliance_id", "user_id");
CREATE INDEX IF NOT EXISTS "alliance_applications_alliance_id_idx" ON "alliance_applications" ("alliance_id");

CREATE TABLE IF NOT EXISTS "alliance_diplomacy" (
  "id" text PRIMARY KEY NOT NULL,
  "alliance_a_id" text NOT NULL REFERENCES "alliances"("id") ON DELETE CASCADE,
  "alliance_b_id" text NOT NULL REFERENCES "alliances"("id") ON DELETE CASCADE,
  "status" text NOT NULL,
  "declared_by_alliance_id" text NOT NULL REFERENCES "alliances"("id") ON DELETE CASCADE,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "alliance_diplomacy_pair_uidx" ON "alliance_diplomacy" ("alliance_a_id", "alliance_b_id");

CREATE TABLE IF NOT EXISTS "world_territories" (
  "id" text PRIMARY KEY NOT NULL,
  "realm" text NOT NULL,
  "q" integer NOT NULL,
  "r" integer NOT NULL,
  "type" text NOT NULL,
  "name_key" text NOT NULL,
  "owner_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "owner_alliance_id" text REFERENCES "alliances"("id") ON DELETE SET NULL,
  "defensive_doctrine" text DEFAULT 'PHALANX' NOT NULL,
  "bonus_json" text DEFAULT '{}' NOT NULL,
  "captured_at" timestamp with time zone
);
CREATE UNIQUE INDEX IF NOT EXISTS "world_territories_realm_q_r_uidx" ON "world_territories" ("realm", "q", "r");
CREATE INDEX IF NOT EXISTS "world_territories_realm_idx" ON "world_territories" ("realm");
CREATE INDEX IF NOT EXISTS "world_territories_owner_alliance_idx" ON "world_territories" ("owner_alliance_id");
CREATE INDEX IF NOT EXISTS "world_territories_owner_user_idx" ON "world_territories" ("owner_user_id");

CREATE TABLE IF NOT EXISTS "territory_garrisons" (
  "id" text PRIMARY KEY NOT NULL,
  "territory_id" text NOT NULL REFERENCES "world_territories"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "unit_id" text NOT NULL,
  "count" integer DEFAULT 0 NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "territory_garrisons_territory_user_unit_uidx" ON "territory_garrisons" ("territory_id", "user_id", "unit_id");
CREATE INDEX IF NOT EXISTS "territory_garrisons_territory_id_idx" ON "territory_garrisons" ("territory_id");

CREATE TABLE IF NOT EXISTS "sac_groups" (
  "id" text PRIMARY KEY NOT NULL,
  "alliance_id" text NOT NULL REFERENCES "alliances"("id") ON DELETE CASCADE,
  "creator_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "mission_type" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" text NOT NULL,
  "target_realm" text NOT NULL,
  "target_q" integer NOT NULL,
  "target_r" integer NOT NULL,
  "window_arrives_at" timestamp with time zone NOT NULL,
  "status" text DEFAULT 'OPEN' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "sac_groups_alliance_id_idx" ON "sac_groups" ("alliance_id");
CREATE INDEX IF NOT EXISTS "sac_groups_status_window_idx" ON "sac_groups" ("status", "window_arrives_at");

CREATE TABLE IF NOT EXISTS "market_offers" (
  "id" text PRIMARY KEY NOT NULL,
  "seller_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "seller_polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "offer_resource" text NOT NULL,
  "offer_amount" integer NOT NULL,
  "request_resource" text NOT NULL,
  "request_amount" integer NOT NULL,
  "status" text DEFAULT 'OPEN' NOT NULL,
  "accepted_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "accepted_polis_id" text REFERENCES "polises"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "market_offers_status_expires_idx" ON "market_offers" ("status", "expires_at");
CREATE INDEX IF NOT EXISTS "market_offers_seller_user_id_idx" ON "market_offers" ("seller_user_id");

CREATE TABLE IF NOT EXISTS "market_npc_usage" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "day_key" text NOT NULL,
  "amount_used" integer DEFAULT 0 NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "market_npc_usage_user_day_uidx" ON "market_npc_usage" ("user_id", "day_key");

CREATE TABLE IF NOT EXISTS "transfer_ledger" (
  "id" text PRIMARY KEY NOT NULL,
  "sender_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "receiver_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "day_key" text NOT NULL,
  "amount_value" integer NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "transfer_ledger_sender_receiver_day_idx" ON "transfer_ledger" ("sender_user_id", "receiver_user_id", "day_key");

CREATE TABLE IF NOT EXISTS "forum_threads" (
  "id" text PRIMARY KEY NOT NULL,
  "category" text NOT NULL,
  "alliance_id" text REFERENCES "alliances"("id") ON DELETE CASCADE,
  "author_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "pinned" boolean DEFAULT false NOT NULL,
  "locked" boolean DEFAULT false NOT NULL,
  "hidden" boolean DEFAULT false NOT NULL,
  "reply_count" integer DEFAULT 0 NOT NULL,
  "last_post_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "forum_threads_category_last_post_idx" ON "forum_threads" ("category", "last_post_at");
CREATE INDEX IF NOT EXISTS "forum_threads_alliance_last_post_idx" ON "forum_threads" ("alliance_id", "last_post_at");
CREATE INDEX IF NOT EXISTS "forum_threads_author_user_id_idx" ON "forum_threads" ("author_user_id");

CREATE TABLE IF NOT EXISTS "forum_posts" (
  "id" text PRIMARY KEY NOT NULL,
  "thread_id" text NOT NULL REFERENCES "forum_threads"("id") ON DELETE CASCADE,
  "author_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "body_md" text NOT NULL,
  "embeds_json" text DEFAULT '{"reports":[],"espionage":[],"coords":[]}' NOT NULL,
  "hidden" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "forum_posts_thread_created_idx" ON "forum_posts" ("thread_id", "created_at");
CREATE INDEX IF NOT EXISTS "forum_posts_author_user_id_idx" ON "forum_posts" ("author_user_id");

CREATE TABLE IF NOT EXISTS "world_titans" (
  "id" text PRIMARY KEY NOT NULL,
  "titan_key" text NOT NULL,
  "realm" text NOT NULL,
  "q" integer NOT NULL,
  "r" integer NOT NULL,
  "max_hp" integer NOT NULL,
  "current_hp" integer NOT NULL,
  "starts_at" timestamp with time zone NOT NULL,
  "ends_at" timestamp with time zone NOT NULL,
  "status" text DEFAULT 'ANNOUNCED' NOT NULL,
  "rewards_distributed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "world_titans_status_window_idx" ON "world_titans" ("status", "starts_at", "ends_at");
CREATE INDEX IF NOT EXISTS "world_titans_realm_status_idx" ON "world_titans" ("realm", "status");

CREATE TABLE IF NOT EXISTS "titan_contributions" (
  "id" text PRIMARY KEY NOT NULL,
  "titan_id" text NOT NULL REFERENCES "world_titans"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "alliance_id" text REFERENCES "alliances"("id") ON DELETE SET NULL,
  "damage" integer DEFAULT 0 NOT NULL,
  "attacks_count" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "titan_contributions_titan_user_uidx" ON "titan_contributions" ("titan_id", "user_id");
CREATE INDEX IF NOT EXISTS "titan_contributions_titan_damage_idx" ON "titan_contributions" ("titan_id", "damage");

CREATE TABLE IF NOT EXISTS "titan_rewards_claimed" (
  "id" text PRIMARY KEY NOT NULL,
  "titan_id" text NOT NULL REFERENCES "world_titans"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "relics_awarded" integer DEFAULT 0 NOT NULL,
  "ambrosia_awarded" integer DEFAULT 0 NOT NULL,
  "title_unlocked" text,
  "claimed_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "titan_rewards_claimed_titan_user_uidx" ON "titan_rewards_claimed" ("titan_id", "user_id");
CREATE INDEX IF NOT EXISTS "titan_rewards_claimed_user_id_idx" ON "titan_rewards_claimed" ("user_id");

CREATE TABLE IF NOT EXISTS "user_cosmetics" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "cosmetic_id" text NOT NULL,
  "unlocked_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_cosmetics_user_cosmetic_uidx" ON "user_cosmetics" ("user_id", "cosmetic_id");
CREATE INDEX IF NOT EXISTS "user_cosmetics_user_id_idx" ON "user_cosmetics" ("user_id");
`;

export const MIGRATION_DDL = `
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'users'
      AND column_name = 'god'
      AND udt_name = 'god_type'
  ) THEN
    ALTER TABLE "users" ALTER COLUMN "god" TYPE text USING "god"::text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'polises'
      AND column_name = 'realm'
      AND udt_name = 'realm_type'
  ) THEN
    ALTER TABLE "polises" ALTER COLUMN "realm" TYPE text USING "realm"::text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'buildings'
      AND column_name = 'type'
      AND udt_name = 'building_type'
  ) THEN
    ALTER TABLE "buildings" ALTER COLUMN "type" TYPE text USING "type"::text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'building_queues'
      AND column_name = 'building_type'
      AND udt_name = 'building_type'
  ) THEN
    ALTER TABLE "building_queues" ALTER COLUMN "building_type" TYPE text USING "building_type"::text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'world_pois'
      AND column_name = 'realm'
      AND udt_name = 'realm_type'
  ) THEN
    ALTER TABLE "world_pois" ALTER COLUMN "realm" TYPE text USING "realm"::text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'world_pois'
      AND column_name = 'type'
      AND udt_name = 'poi_type'
  ) THEN
    ALTER TABLE "world_pois" ALTER COLUMN "type" TYPE text USING "type"::text;
  END IF;
END $$;

ALTER TABLE "polises" ADD COLUMN IF NOT EXISTS "era" integer DEFAULT 1 NOT NULL;
ALTER TABLE "polises" ADD COLUMN IF NOT EXISTS "defensive_doctrine" text DEFAULT 'PHALANX' NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "relics" integer DEFAULT 0 NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'server_config'
      AND column_name = 'night_truce_mode'
  ) THEN
    ALTER TABLE "server_config" ADD COLUMN "night_truce_mode" text DEFAULT 'OFF' NOT NULL;
    UPDATE "server_config"
    SET "night_truce_mode" = CASE
      WHEN "night_truce_enabled" THEN 'STRICT_BLOCK'
      ELSE 'OFF'
    END;
  END IF;
END $$;

ALTER TABLE "server_config" ALTER COLUMN "night_truce_enabled" SET DEFAULT false;

ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "newbie_protection_enabled" boolean DEFAULT true NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "newbie_protection_max_points" integer DEFAULT 500 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "newbie_protection_ratio" double precision DEFAULT 0.2 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "anti_bashing_enabled" boolean DEFAULT true NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "anti_bashing_max_attacks_per_day" integer DEFAULT 6 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "base_polis_cap" integer DEFAULT 2 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "max_polis_cap" integer DEFAULT 8 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "market_min_ratio" double precision DEFAULT 0.5 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "market_max_ratio" double precision DEFAULT 2.0 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "npc_daily_cap_per_market_level" integer DEFAULT 500 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "anti_pushing_max_daily_gift" integer DEFAULT 2000 NOT NULL;
ALTER TABLE "server_config" ADD COLUMN IF NOT EXISTS "universe_mode" text DEFAULT 'CONTINUOUS' NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "newbie_protection_broken_at" timestamp with time zone;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "equipped_frame" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "equipped_title" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "equipped_theme" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "glory" integer DEFAULT 0 NOT NULL;
ALTER TABLE "polises" ADD COLUMN IF NOT EXISTS "skin_id" text;
ALTER TABLE "polises" ADD COLUMN IF NOT EXISTS "notes" text DEFAULT '' NOT NULL;
ALTER TABLE "expeditions" ADD COLUMN IF NOT EXISTS "target_expedition_id" text;
ALTER TABLE "expeditions" ADD COLUMN IF NOT EXISTS "intercept_hex_json" text;
ALTER TABLE "expeditions" ADD COLUMN IF NOT EXISTS "sac_group_id" text;
CREATE INDEX IF NOT EXISTS "expeditions_sac_group_id_idx" ON "expeditions" ("sac_group_id");

INSERT INTO "buildings" ("id", "polis_id", "type", "level")
SELECT p."id" || ':' || v."type", p."id", v."type", v."level"
FROM "polises" p
CROSS JOIN (VALUES ('HOUSING', 1), ('ACADEMY', 0), ('MARKET', 0), ('WALL', 0)) AS v("type", "level")
ON CONFLICT ("polis_id", "type") DO NOTHING;
`;

export async function runDatabaseBootstrap(
  executeRaw: (sql: string) => Promise<void>
): Promise<void> {
  await executeRaw(BOOTSTRAP_DDL);
  await executeRaw(MIGRATION_DDL);
}

export async function ensureDatabaseReady(): Promise<DelosDatabase> {
  const state = getDbState();
  if (!state.initPromise) {
    state.initPromise = runDatabaseBootstrap(state.executeRaw).catch((err) => {
      state.initPromise = null;
      throw err;
    });
  }
  await state.initPromise;
  return state.db;
}

export function getDb(): DelosDatabase {
  return getDbState().db;
}

export async function withTransaction<T>(
  db: DelosDatabase,
  fn: (tx: DelosDatabase) => Promise<T>
): Promise<T> {
  return (db as PgliteDatabase<typeof schema>).transaction(async (tx) =>
    fn(tx as unknown as DelosDatabase)
  );
}
