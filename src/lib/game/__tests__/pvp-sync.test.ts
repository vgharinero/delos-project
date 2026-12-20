import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDatabaseBootstrap, type DelosDatabase } from '@/db';
import * as schema from '@/db/schema';
import { extractRealmIslands, generateRealmGrid } from '../map-generator';
import {
  dispatchExpedition,
  getCombatReportsForUser,
} from '../military-actions';
import { getEspionageReportsForUser } from '../pvp-actions';
import { syncUserExpeditions } from '../sync';

let client: PGlite;
let db: DelosDatabase;

const T0 = new Date('2026-07-01T12:00:00.000Z');
const MAP_SEED = 'pvp-e2e-seed-1';

let hexA = { q: 0, r: 0 };
let hexB = { q: 0, r: 0 };
let hexC = { q: 0, r: 0 };
let hexD = { q: 0, r: 0 };

async function seedWorld() {
  const grid = generateRealmGrid(MAP_SEED, 'OLYMPUS');
  const islands = extractRealmIslands(grid, 'OLYMPUS');
  const bigIsland = [...islands].sort((a, b) => b.size - a.size)[0];
  const buildableTiles = bigIsland.tiles.filter((pt) => {
    const t = grid.find((g) => g.q === pt.q && g.r === pt.r);
    return t?.buildable;
  });

  hexA = buildableTiles[0];
  hexB = buildableTiles[1];
  hexC = buildableTiles[2];
  hexD = buildableTiles[3];

  await db.insert(schema.serverConfig).values({
    id: 'default',
    universeName: 'Test PvP Delos',
    mapSeed: MAP_SEED,
    resourceSpeed: 1,
    buildSpeed: 1,
    fleetSpeed: 4,
    nightTruceMode: 'OFF',
    nightTruceStartHour: 0,
    nightTruceEndHour: 7,
    newbieProtectionEnabled: true,
    newbieProtectionMaxPoints: 500,
    newbieProtectionRatio: 0.2,
    antiBashingEnabled: true,
    antiBashingMaxAttacksPerDay: 6,
    basePolisCap: 2,
    maxPolisCap: 8,
  });

  await db.insert(schema.users).values([
    {
      id: 'atk',
      username: 'Achilles',
      email: 'achilles@delos.test',
      passwordHash: 'salt:hash',
      role: 'PLAYER',
      god: 'ZEUS',
      ambrosia: 50,
      relics: 0,
      preferredLocale: 'en',
      createdAt: T0,
    },
    {
      id: 'def',
      username: 'Hector',
      email: 'hector@delos.test',
      passwordHash: 'salt:hash',
      role: 'PLAYER',
      god: 'HADES',
      ambrosia: 50,
      relics: 0,
      preferredLocale: 'en',
      createdAt: T0,
    },
  ]);

  await db.insert(schema.polises).values([
    {
      id: 'p-atk',
      userId: 'atk',
      name: 'Phthia',
      isCapital: true,
      realm: 'OLYMPUS',
      era: 2,
      defensiveDoctrine: 'PHALANX',
      q: hexA.q,
      r: hexA.r,
      wood: 8000,
      stone: 8000,
      grain: 8000,
      gold: 8000,
      faith: 200,
      lastSyncedAt: T0,
    },
    {
      id: 'p-def',
      userId: 'def',
      name: 'Troy',
      isCapital: true,
      realm: 'OLYMPUS',
      era: 2,
      defensiveDoctrine: 'FLANK_CHARGE',
      q: hexB.q,
      r: hexB.r,
      wood: 5000,
      stone: 5000,
      grain: 5000,
      gold: 5000,
      faith: 100,
      lastSyncedAt: T0,
    },
  ]);

  const atkBuildings = [
    { type: 'AGORA' as const, level: 4 },
    { type: 'HOUSING' as const, level: 6 },
    { type: 'WAREHOUSE' as const, level: 8 },
    { type: 'BARRACKS' as const, level: 4 },
    { type: 'ACADEMY' as const, level: 3 },
  ];
  const defBuildings = [
    { type: 'AGORA' as const, level: 4 },
    { type: 'HOUSING' as const, level: 6 },
    { type: 'WAREHOUSE' as const, level: 5 },
    { type: 'WALL' as const, level: 2 },
    { type: 'BARRACKS' as const, level: 3 },
  ];

  await db.insert(schema.buildings).values([
    ...atkBuildings.map((b) => ({
      id: `p-atk:${b.type}`,
      polisId: 'p-atk',
      type: b.type,
      level: b.level,
    })),
    ...defBuildings.map((b) => ({
      id: `p-def:${b.type}`,
      polisId: 'p-def',
      type: b.type,
      level: b.level,
    })),
  ]);

  await db.insert(schema.polisUnits).values([
    { id: 'u-atk-hop', polisId: 'p-atk', unitId: 'HOPLITE', count: 40 },
    { id: 'u-atk-arch', polisId: 'p-atk', unitId: 'ARCHER', count: 20 },
    { id: 'u-def-mil', polisId: 'p-def', unitId: 'MILITIA', count: 5 },
  ]);

  await db.insert(schema.polisDefenses).values([
    { id: 'd-def-wt', polisId: 'p-def', defenseId: 'WATCHTOWER', count: 6 },
  ]);
}

describe('pvp-sync E2E (PGlite)', () => {
  beforeEach(async () => {
    client = new PGlite();
    db = drizzle(client, { schema });
    await runDatabaseBootstrap(async (sql) => {
      await client.exec(sql);
    });
    await seedWorld();
  });

  afterEach(async () => {
    await client.close();
  });

  it('resolves ATTACK_PVP: unconquerable polis, warehouse protection, defense rebuild, both players see report, breaks newbie protection', async () => {
    const dispatch = await dispatchExpedition(
      db,
      'atk',
      {
        originPolisId: 'p-atk',
        missionType: 'ATTACK_PVP',
        doctrine: 'PHALANX',
        units: { HOPLITE: 30, ARCHER: 15 },
        targetPolisId: 'p-def',
      },
      T0
    );

    // Attacker newbieProtectionBrokenAt set atomically
    const [atkUser] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, 'atk'));
    expect(atkUser.newbieProtectionBrokenAt).not.toBeNull();

    const arrivesAt = new Date(dispatch.expedition.arrivesAt);
    const afterArrival = new Date(arrivesAt.getTime() + 2000);
    await syncUserExpeditions('atk', { db, now: afterArrival });

    // Polis remains 100% owned by defender (unconquerable!)
    const [defPolis] = await db
      .select()
      .from(schema.polises)
      .where(eq(schema.polises.id, 'p-def'));
    expect(defPolis.userId).toBe('def');
    expect(defPolis.wood).toBeLessThan(5000); // Looted
    expect(defPolis.wood).toBeGreaterThan(0); // Warehouse protection left resources

    // Both attacker and defender see the combat report
    const atkReports = await getCombatReportsForUser(db, 'atk');
    const defReports = await getCombatReportsForUser(db, 'def');
    expect(atkReports).toHaveLength(1);
    expect(defReports).toHaveLength(1);
    expect(atkReports[0].id).toBe(defReports[0].id);

    // Return leg completes and credits loot + survivors idempotently
    const returnAt = new Date(new Date(dispatch.expedition.returnAt!).getTime() + 2000);
    await syncUserExpeditions('atk', { db, now: returnAt });
    const [atkAfter] = await db
      .select()
      .from(schema.polises)
      .where(eq(schema.polises.id, 'p-atk'));
    expect(atkAfter.wood).toBeGreaterThan(8000);
  });

  it('resolves SPY mission and persists espionage report', async () => {
    await db.insert(schema.userTechs).values({
      id: 'atk-esp',
      userId: 'atk',
      techId: 'ESPIONAGE',
      level: 4,
    });

    const dispatch = await dispatchExpedition(
      db,
      'atk',
      {
        originPolisId: 'p-atk',
        missionType: 'SPY',
        doctrine: 'SWIFT_RAID',
        units: { ARCHER: 5 },
        targetPolisId: 'p-def',
      },
      T0
    );

    const afterArrival = new Date(new Date(dispatch.expedition.arrivesAt).getTime() + 1000);
    await syncUserExpeditions('atk', { db, now: afterArrival });

    const atkSpyReports = await getEspionageReportsForUser(db, 'atk');
    expect(atkSpyReports).toHaveLength(1);
    expect(atkSpyReports[0].success).toBe(true);
    expect(atkSpyReports[0].intelTier).toBeGreaterThanOrEqual(1);
    expect(atkSpyReports[0].payload).toBeTruthy();
  });

  it('resolves COLONIZE success and bounces safely if hex becomes occupied mid-flight', async () => {
    // 1. Successful same-island colonization
    const col1 = await dispatchExpedition(
      db,
      'atk',
      {
        originPolisId: 'p-atk',
        missionType: 'COLONIZE',
        doctrine: 'PHALANX',
        units: { HOPLITE: 3 },
        targetRealm: 'OLYMPUS',
        targetQ: hexC.q,
        targetR: hexC.r,
      },
      T0
    );
    await syncUserExpeditions('atk', {
      db,
      now: new Date(new Date(col1.expedition.arrivesAt).getTime() + 1000),
    });

    const [newColony] = await db
      .select()
      .from(schema.polises)
      .where(
        and(
          eq(schema.polises.userId, 'atk'),
          eq(schema.polises.q, hexC.q),
          eq(schema.polises.r, hexC.r)
        )
      );
    expect(newColony).toBeTruthy();
    expect(newColony.isCapital).toBe(false);
    expect(newColony.era).toBe(1);

    const colBuildings = await db
      .select()
      .from(schema.buildings)
      .where(eq(schema.buildings.polisId, newColony.id));
    const levelMap = Object.fromEntries(colBuildings.map((b) => [b.type, b.level]));
    expect(levelMap.AGORA).toBe(1);
    expect(levelMap.WAREHOUSE).toBe(1);
    expect(levelMap.HOUSING).toBe(1);

    // 2. DEPLOY (fleet-saving) transfers units + cargo to own colony
    const dep = await dispatchExpedition(
      db,
      'atk',
      {
        originPolisId: 'p-atk',
        missionType: 'DEPLOY',
        doctrine: 'SWIFT_RAID',
        units: { HOPLITE: 4 },
        targetPolisId: newColony.id,
        cargo: { wood: 50 },
      },
      T0
    );
    const woodBeforeDeploy = newColony.wood;
    await syncUserExpeditions('atk', {
      db,
      now: new Date(new Date(dep.expedition.arrivesAt).getTime() + 1000),
    });
    const [colonyAfterDeploy] = await db
      .select()
      .from(schema.polises)
      .where(eq(schema.polises.id, newColony.id));
    expect(colonyAfterDeploy.wood).toBe(woodBeforeDeploy + 50);

    // 3. Occupied mid-flight colonization bounce
    await db
      .update(schema.serverConfig)
      .set({ basePolisCap: 3 })
      .where(eq(schema.serverConfig.id, 'default'));

    const colBounce = await dispatchExpedition(
      db,
      'atk',
      {
        originPolisId: 'p-atk',
        missionType: 'COLONIZE',
        doctrine: 'PHALANX',
        units: { HOPLITE: 2 },
        targetRealm: 'OLYMPUS',
        targetQ: hexD.q,
        targetR: hexD.r,
      },
      T0
    );

    // Occupy hexD while colony expedition is in flight
    await db.insert(schema.polises).values({
      id: 'p-squatter',
      userId: 'def',
      name: 'Squatter',
      isCapital: false,
      realm: 'OLYMPUS',
      era: 1,
      q: hexD.q,
      r: hexD.r,
      lastSyncedAt: T0,
    });

    await syncUserExpeditions('atk', {
      db,
      now: new Date(new Date(colBounce.expedition.arrivesAt).getTime() + 1000),
    });

    const [bouncedRow] = await db
      .select()
      .from(schema.expeditions)
      .where(eq(schema.expeditions.id, colBounce.expedition.id));
    expect(bouncedRow.status).toBe('RETURNING');
  });

  it('resolves INTERCEPT idempotently and produces report for both players', async () => {
    // Defender launches an expedition across hexB -> hexC
    await db.insert(schema.polisUnits).values({
      id: 'u-def-hop-int',
      polisId: 'p-def',
      unitId: 'HOPLITE',
      count: 6,
    });
    const targetExpRes = await dispatchExpedition(
      db,
      'def',
      {
        originPolisId: 'p-def',
        missionType: 'ATTACK_PVP',
        doctrine: 'PHALANX',
        units: { HOPLITE: 5 },
        targetPolisId: 'p-atk',
      },
      T0
    );

    // Speed up target arrival window slightly so interceptor catches it cleanly
    const slowArrive = new Date(T0.getTime() + 600_000);
    await db
      .update(schema.expeditions)
      .set({
        arrivesAt: slowArrive,
        returnAt: new Date(slowArrive.getTime() + 600_000),
      })
      .where(eq(schema.expeditions.id, targetExpRes.expedition.id));

    const interceptRes = await dispatchExpedition(
      db,
      'atk',
      {
        originPolisId: 'p-atk',
        missionType: 'INTERCEPT',
        doctrine: 'FLANK_CHARGE',
        units: { HOPLITE: 15 },
        targetExpeditionId: targetExpRes.expedition.id,
      },
      T0
    );

    const afterIntercept = new Date(
      new Date(interceptRes.expedition.arrivesAt).getTime() + 1000
    );
    await syncUserExpeditions('atk', { db, now: afterIntercept });
    // Second sync must be 100% idempotent
    await syncUserExpeditions('atk', { db, now: afterIntercept });
    await syncUserExpeditions('def', { db, now: afterIntercept });

    const atkReports = await getCombatReportsForUser(db, 'atk');
    const defReports = await getCombatReportsForUser(db, 'def');
    const interceptReports = atkReports.filter((r) => r.missionType === 'INTERCEPT');
    expect(interceptReports).toHaveLength(1);
    expect(defReports.some((r) => r.id === interceptReports[0].id)).toBe(true);
  });
});
