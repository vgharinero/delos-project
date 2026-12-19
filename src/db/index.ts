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

const BOOTSTRAP_DDL = `
DO $$ BEGIN
  CREATE TYPE "realm_type" AS ENUM ('OLYMPUS', 'ATLANTIS', 'TARTARUS', 'SKY', 'ELYSIAN_FIELDS', 'GARDEN_OF_HESPERIDES');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "god_type" AS ENUM ('ZEUS', 'POSEIDON', 'HADES', 'HERA', 'DEMETER', 'HESTIA');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "building_type" AS ENUM ('LUMBER_MILL', 'STONE_QUARRY', 'GRAIN_FARM', 'GOLD_MINE', 'AGORA', 'TEMPLE', 'AMPHITHEATER', 'WAREHOUSE', 'BARRACKS', 'SHIPYARD');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "poi_type" AS ENUM ('MONSTER_LAIR', 'BARBARIAN_CAMP', 'SACRED_SHRINE', 'ANCIENT_RUINS');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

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
  "night_truce_enabled" boolean DEFAULT true NOT NULL,
  "night_truce_start_hour" integer DEFAULT 0 NOT NULL,
  "night_truce_end_hour" integer DEFAULT 7 NOT NULL,
  "initialized_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "users" (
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
CREATE UNIQUE INDEX IF NOT EXISTS "polises_realm_q_r_uidx" ON "polises" ("realm", "q", "r");
CREATE INDEX IF NOT EXISTS "polises_user_id_idx" ON "polises" ("user_id");

CREATE TABLE IF NOT EXISTS "buildings" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "type" "building_type" NOT NULL,
  "level" integer DEFAULT 0 NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "buildings_polis_type_uidx" ON "buildings" ("polis_id", "type");
CREATE INDEX IF NOT EXISTS "buildings_polis_id_idx" ON "buildings" ("polis_id");

CREATE TABLE IF NOT EXISTS "building_queues" (
  "id" text PRIMARY KEY NOT NULL,
  "polis_id" text NOT NULL REFERENCES "polises"("id") ON DELETE CASCADE,
  "building_type" "building_type" NOT NULL,
  "target_level" integer NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "completes_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "building_queues_polis_id_idx" ON "building_queues" ("polis_id");

CREATE TABLE IF NOT EXISTS "world_pois" (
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
CREATE UNIQUE INDEX IF NOT EXISTS "world_pois_realm_q_r_uidx" ON "world_pois" ("realm", "q", "r");
CREATE INDEX IF NOT EXISTS "world_pois_realm_idx" ON "world_pois" ("realm");
`;

export async function ensureDatabaseReady(): Promise<DelosDatabase> {
  const state = getDbState();
  if (!state.initPromise) {
    state.initPromise = state.executeRaw(BOOTSTRAP_DDL).catch((err) => {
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
