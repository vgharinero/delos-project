import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { runDatabaseBootstrap } from '@/db';

const LEGACY_M1_DDL = `
CREATE TYPE "realm_type" AS ENUM ('OLYMPUS', 'ATLANTIS', 'TARTARUS', 'SKY', 'ELYSIAN_FIELDS', 'GARDEN_OF_HESPERIDES');
CREATE TYPE "god_type" AS ENUM ('ZEUS', 'POSEIDON', 'HADES', 'HERA', 'DEMETER', 'HESTIA');
CREATE TYPE "building_type" AS ENUM ('LUMBER_MILL', 'STONE_QUARRY', 'GRAIN_FARM', 'GOLD_MINE', 'AGORA', 'TEMPLE', 'AMPHITHEATER', 'WAREHOUSE', 'BARRACKS', 'SHIPYARD');
CREATE TYPE "poi_type" AS ENUM ('MONSTER_LAIR', 'BARBARIAN_CAMP', 'SACRED_SHRINE', 'ANCIENT_RUINS');
CREATE TYPE "user_role" AS ENUM ('ADMIN', 'PLAYER');
CREATE TYPE "locale_type" AS ENUM ('en', 'es');

CREATE TABLE "server_config" (
  "id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
  "universe_name" text NOT NULL,
  "map_seed" text NOT NULL,
  "resource_speed" double precision DEFAULT 1 NOT NULL,
  "build_speed" double precision DEFAULT 1 NOT NULL,
  "fleet_speed" double precision DEFAULT 1 NOT NULL,
  "pve_density" text DEFAULT 'normal' NOT NULL,
  "night_truce_enabled" boolean DEFAULT true NOT NULL,
  "night_truce_start_hour" integer DEFAULT 0 NOT NULL,
  "night_truce_end_hour" integer DEFAULT 7 NOT NULL,
  "initialized_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "users" (
  "id" text PRIMARY KEY NOT NULL,
  "username" text NOT NULL UNIQUE,
  "email" text NOT NULL UNIQUE,
  "password_hash" text NOT NULL,
  "role" "user_role" DEFAULT 'PLAYER' NOT NULL,
  "god" "god_type" NOT NULL,
  "ambrosia" integer DEFAULT 50 NOT NULL,
  "preferred_locale" "locale_type" DEFAULT 'en' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "polises" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "is_capital" boolean DEFAULT false NOT NULL,
  "realm" "realm_type" NOT NULL,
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
CREATE UNIQUE INDEX "polises_realm_q_r_uidx" ON "polises" ("realm", "q", "r");

CREATE TABLE "buildings" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "type" "building_type" NOT NULL,
  "level" integer DEFAULT 0 NOT NULL
);
CREATE UNIQUE INDEX "buildings_polis_type_uidx" ON "buildings" ("polis_id", "type");

CREATE TABLE "building_queues" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "building_type" "building_type" NOT NULL,
  "target_level" integer NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "completes_at" timestamp with time zone NOT NULL
);

CREATE TABLE "world_pois" (
  "id" text PRIMARY KEY NOT NULL,
  "realm" "realm_type" NOT NULL,
  "q" integer NOT NULL,
  "r" integer NOT NULL,
  "type" "poi_type" NOT NULL,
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

INSERT INTO "server_config" ("id", "universe_name", "map_seed", "night_truce_enabled")
VALUES ('default', 'Legacy Delos', 'seed-m1', true);

INSERT INTO "users" ("id", "username", "email", "password_hash", "role", "god")
VALUES ('u1', 'Pericles', 'pericles@delos.test', 'salt:hash', 'ADMIN', 'ZEUS');

INSERT INTO "polises" ("id", "user_id", "name", "is_capital", "realm", "q", "r")
VALUES ('p1', 'u1', 'Athens', true, 'OLYMPUS', 5, 4);

INSERT INTO "buildings" ("id", "polis_id", "type", "level") VALUES
  ('b1', 'p1', 'AGORA', 3),
  ('b2', 'p1', 'WAREHOUSE', 2),
  ('b3', 'p1', 'LUMBER_MILL', 4),
  ('b4', 'p1', 'STONE_QUARRY', 2),
  ('b5', 'p1', 'GRAIN_FARM', 3),
  ('b6', 'p1', 'GOLD_MINE', 1),
  ('b7', 'p1', 'TEMPLE', 1),
  ('b8', 'p1', 'AMPHITHEATER', 0),
  ('b9', 'p1', 'BARRACKS', 2),
  ('b10', 'p1', 'SHIPYARD', 1);
`;

describe('dual-DB schema bootstrap and idempotent migration', () => {
  it('migrates legacy Milestone-1 pgEnum tables to text, adds era & night_truce_mode, and backfills the 4 new buildings', async () => {
    const client = new PGlite();
    await client.exec(LEGACY_M1_DDL);

    const exec = async (sql: string) => {
      await client.exec(sql);
    };

    await runDatabaseBootstrap(exec);
    // Run a second time to verify full idempotency
    await runDatabaseBootstrap(exec);

    // Extensible columns are now text (not pgEnum)
    const colTypes = await client.query<{
      table_name: string;
      column_name: string;
      udt_name: string;
    }>(`
      SELECT table_name, column_name, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (
          (table_name = 'users' AND column_name = 'god') OR
          (table_name = 'polises' AND column_name = 'realm') OR
          (table_name = 'buildings' AND column_name = 'type') OR
          (table_name = 'building_queues' AND column_name = 'building_type') OR
          (table_name = 'world_pois' AND column_name IN ('realm', 'type'))
        )
      ORDER BY table_name, column_name;
    `);
    expect(colTypes.rows.length).toBe(6);
    for (const row of colTypes.rows) {
      expect(row.udt_name).toBe('text');
    }

    // Legacy server_config receives night_truce_mode backfilled from night_truce_enabled
    const configRows = await client.query<{
      night_truce_enabled: boolean;
      night_truce_mode: string;
    }>(`SELECT night_truce_enabled, night_truce_mode FROM server_config WHERE id = 'default'`);
    expect(configRows.rows[0]).toEqual({
      night_truce_enabled: true,
      night_truce_mode: 'STRICT_BLOCK',
    });

    // Legacy polis receives era = 1
    const polisRows = await client.query<{ era: number }>(
      `SELECT era FROM polises WHERE id = 'p1'`
    );
    expect(polisRows.rows[0].era).toBe(1);

    // Existing 10 buildings untouched + 4 new buildings inserted cleanly
    const buildingRows = await client.query<{ type: string; level: number }>(
      `SELECT type, level FROM buildings WHERE polis_id = 'p1' ORDER BY type`
    );
    const levelMap = new Map(buildingRows.rows.map((r) => [r.type, r.level]));
    expect(levelMap.size).toBe(14);
    expect(levelMap.get('AGORA')).toBe(3);
    expect(levelMap.get('LUMBER_MILL')).toBe(4);
    expect(levelMap.get('HOUSING')).toBe(1);
    expect(levelMap.get('ACADEMY')).toBe(0);
    expect(levelMap.get('MARKET')).toBe(0);
    expect(levelMap.get('WALL')).toBe(0);

    // Phase 1 progression tables exist with text IDs and zero new pgEnums
    const progressionTables = await client.query<{ table_name: string }>(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'user_minor_gods',
          'user_techs',
          'user_devotions',
          'research_queues',
          'active_divine_powers',
          'divine_power_cooldowns'
        )
      ORDER BY table_name;
    `);
    expect(progressionTables.rows.map((r) => r.table_name)).toEqual([
      'active_divine_powers',
      'divine_power_cooldowns',
      'research_queues',
      'user_devotions',
      'user_minor_gods',
      'user_techs',
    ]);

    const progressionColTypes = await client.query<{
      table_name: string;
      column_name: string;
      udt_name: string;
    }>(`
      SELECT table_name, column_name, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (
          (table_name = 'user_minor_gods' AND column_name = 'minor_god_id') OR
          (table_name = 'user_techs' AND column_name = 'tech_id') OR
          (table_name = 'user_devotions' AND column_name = 'devotion_id') OR
          (table_name = 'research_queues' AND column_name IN ('track', 'target_id')) OR
          (table_name = 'active_divine_powers' AND column_name = 'power_id') OR
          (table_name = 'divine_power_cooldowns' AND column_name = 'power_id')
        );
    `);
    expect(progressionColTypes.rows).toHaveLength(7);
    for (const row of progressionColTypes.rows) {
      expect(row.udt_name).toBe('text');
    }

    const enumRows = await client.query<{ typname: string }>(`
      SELECT t.typname
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public' AND t.typtype = 'e'
      ORDER BY t.typname;
    `);
    expect(enumRows.rows.map((r) => r.typname)).not.toContain('minor_god_type');
    expect(enumRows.rows.map((r) => r.typname)).not.toContain('tech_type');
    expect(enumRows.rows.map((r) => r.typname)).not.toContain('devotion_type');
    expect(enumRows.rows.map((r) => r.typname)).not.toContain('divine_power_type');
    expect(enumRows.rows.map((r) => r.typname)).not.toContain('research_track');

    await client.close();
  });

  it('bootstraps a fresh database with canonical defaults (night_truce_mode = OFF, enabled = false)', async () => {
    const client = new PGlite();
    await runDatabaseBootstrap(async (sql) => {
      await client.exec(sql);
    });

    await client.exec(`
      INSERT INTO "server_config" ("id", "universe_name", "map_seed")
      VALUES ('default', 'Fresh Delos', 'fresh-seed');
    `);

    const rows = await client.query<{
      night_truce_enabled: boolean;
      night_truce_mode: string;
    }>(`SELECT night_truce_enabled, night_truce_mode FROM server_config WHERE id = 'default'`);
    expect(rows.rows[0]).toEqual({
      night_truce_enabled: false,
      night_truce_mode: 'OFF',
    });

    const enumRows = await client.query<{ typname: string }>(`
      SELECT t.typname
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public' AND t.typtype = 'e'
      ORDER BY t.typname;
    `);
    expect(enumRows.rows.map((r) => r.typname)).toEqual([
      'locale_type',
      'user_role',
    ]);

    await client.close();
  });
});
