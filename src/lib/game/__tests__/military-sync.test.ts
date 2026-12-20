import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDatabaseBootstrap, type DelosDatabase } from '@/db';
import * as schema from '@/db/schema';
import { extractRealmIslands, generateRealmGrid } from '../map-generator';
import {
  cancelMilitaryQueueItem,
  dispatchExpedition,
  getCombatReportById,
  getMilitaryState,
  recallExpedition,
  recruitMilitaryEntity,
  setPolisDefensiveDoctrine,
} from '../military-actions';
import {
  syncPolisState,
  syncRealmPoiRespawns,
  syncUnitQueues,
  syncUserExpeditions,
} from '../sync';

let client: PGlite;
let db: DelosDatabase;

const T0 = new Date('2026-07-01T12:00:00.000Z');
const MAP_SEED = 'military-e2e-seed';

let originHex = { q: 0, r: 0 };
let campHex = { q: 0, r: 0 };
let ruinsHex = { q: 0, r: 0 };
let lairHex = { q: 0, r: 0 };

async function seedWorld() {
  const grid = generateRealmGrid(MAP_SEED, 'OLYMPUS');
  const islands = extractRealmIslands(grid, 'OLYMPUS');
  const bigIsland = [...islands].sort((a, b) => b.size - a.size)[0];

  originHex = bigIsland.tiles[0];
  campHex = bigIsland.tiles[1];
  ruinsHex = bigIsland.tiles[2];
  lairHex = bigIsland.tiles[Math.min(3, bigIsland.tiles.length - 1)];

  await db.insert(schema.serverConfig).values({
    id: 'default',
    universeName: 'Test Military Delos',
    mapSeed: MAP_SEED,
    resourceSpeed: 1,
    buildSpeed: 1,
    fleetSpeed: 5,
  });

  await db.insert(schema.users).values({
    id: 'u1',
    username: 'Leonidas',
    email: 'leonidas@delos.test',
    passwordHash: 'salt:hash',
    role: 'PLAYER',
    god: 'ZEUS',
    ambrosia: 50,
    relics: 2,
    preferredLocale: 'en',
  });

  await db.insert(schema.polises).values({
    id: 'p1',
    userId: 'u1',
    name: 'Sparta',
    isCapital: true,
    realm: 'OLYMPUS',
    era: 2,
    defensiveDoctrine: 'PHALANX',
    q: originHex.q,
    r: originHex.r,
    wood: 10000,
    stone: 10000,
    grain: 10000,
    gold: 10000,
    faith: 500,
    lastSyncedAt: T0,
  });

  const baseBuildings = [
    { type: 'AGORA' as const, level: 4 },
    { type: 'HOUSING' as const, level: 6 },
    { type: 'WAREHOUSE' as const, level: 10 },
    { type: 'LUMBER_MILL' as const, level: 2 },
    { type: 'STONE_QUARRY' as const, level: 2 },
    { type: 'GRAIN_FARM' as const, level: 4 },
    { type: 'GOLD_MINE' as const, level: 2 },
    { type: 'ACADEMY' as const, level: 3 },
    { type: 'TEMPLE' as const, level: 3 },
    { type: 'BARRACKS' as const, level: 4 },
    { type: 'SHIPYARD' as const, level: 2 },
    { type: 'WALL' as const, level: 3 },
  ];

  await db.insert(schema.buildings).values(
    baseBuildings.map((b) => ({
      id: `p1:${b.type}`,
      polisId: 'p1',
      type: b.type,
      level: b.level,
    }))
  );

  await db.insert(schema.worldPois).values([
    {
      id: 'poi-camp',
      realm: 'OLYMPUS',
      q: campHex.q,
      r: campHex.r,
      type: 'BARBARIAN_CAMP',
      nameKey: 'thracian_raiders',
      tier: 1,
      power: 120,
      rewardWood: 260,
      rewardStone: 200,
      rewardGrain: 180,
      rewardGold: 160,
      rewardAmbrosia: 3,
      respawnsAt: null,
    },
    {
      id: 'poi-ruins',
      realm: 'OLYMPUS',
      q: ruinsHex.q,
      r: ruinsHex.r,
      type: 'ANCIENT_RUINS',
      nameKey: 'mycenaean_vault',
      tier: 1,
      power: 110,
      rewardWood: 210,
      rewardStone: 240,
      rewardGrain: 90,
      rewardGold: 260,
      rewardAmbrosia: 10,
      respawnsAt: null,
    },
    {
      id: 'poi-lair',
      realm: 'OLYMPUS',
      q: lairHex.q,
      r: lairHex.r,
      type: 'MONSTER_LAIR',
      nameKey: 'hydra_cove',
      tier: 1,
      power: 150,
      rewardWood: 180,
      rewardStone: 140,
      rewardGrain: 100,
      rewardGold: 220,
      rewardAmbrosia: 8,
      respawnsAt: null,
    },
  ]);
}

describe('military zero-cron sync, queues, expeditions & PvE (PGlite)', () => {
  beforeEach(async () => {
    client = new PGlite();
    await runDatabaseBootstrap(async (sql) => {
      await client.exec(sql);
    });
    db = drizzle(client, { schema });
    await seedWorld();
  });

  afterEach(async () => {
    await client.close();
  });

  it('creates zero new pgEnums and keeps new columns as text', async () => {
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

    const colRows = await client.query<{ table_name: string; column_name: string; udt_name: string }>(`
      SELECT table_name, column_name, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (
          (table_name = 'polises' AND column_name = 'defensive_doctrine') OR
          (table_name = 'polis_units' AND column_name = 'unit_id') OR
          (table_name = 'polis_defenses' AND column_name = 'defense_id') OR
          (table_name = 'unit_queues' AND column_name IN ('queue_kind', 'building_id', 'entity_id')) OR
          (table_name = 'expeditions' AND column_name IN ('doctrine', 'mission_type', 'status')) OR
          (table_name = 'combat_reports' AND column_name IN ('winner', 'attacker_doctrine', 'defender_doctrine'))
        );
    `);
    expect(colRows.rows.length).toBeGreaterThanOrEqual(12);
    for (const row of colRows.rows) {
      expect(row.udt_name).toBe('text');
    }
  });

  it('handles partial unit queue completion, full completion, and proportional cancel refund', async () => {
    const rec = await recruitMilitaryEntity(
      db,
      'u1',
      'p1',
      { kind: 'unit', entityId: 'HOPLITE', quantity: 5 },
      T0
    );
    const unitDurMs = rec.queueItem.unitDurationSeconds * 1000;

    // Advance enough time for 2 of 5 hoplites to finish
    const afterTwo = new Date(T0.getTime() + unitDurMs * 2 + 500);
    const credited1 = await syncUnitQueues('p1', { db, now: afterTwo });
    expect(credited1).toBe(2);

    // Re-running sync at same timestamp credits 0 (idempotent)
    const creditedDup = await syncUnitQueues('p1', { db, now: afterTwo });
    expect(creditedDup).toBe(0);

    // Cancel remaining 3 hoplites -> proportional 80% refund of 3 hoplites
    const canceled = await cancelMilitaryQueueItem(
      db,
      'u1',
      'p1',
      rec.queueItem.id,
      afterTwo
    );
    expect(canceled.completedBeforeCancel).toBe(2);
    expect(canceled.remainingCanceled).toBe(3);
    expect(canceled.refunded.wood).toBe(Math.floor(55 * 3 * 0.8));

    const [hopliteRow] = await db
      .select()
      .from(schema.polisUnits)
      .where(eq(schema.polisUnits.polisId, 'p1'));
    expect(hopliteRow.count).toBe(2);

    // Defenses queue full completion
    const defRec = await recruitMilitaryEntity(
      db,
      'u1',
      'p1',
      { kind: 'defense', entityId: 'WATCHTOWER', quantity: 2 },
      afterTwo
    );
    const afterDef = new Date(new Date(defRec.queueItem.completesAt).getTime() + 1000);
    await syncUnitQueues('p1', { db, now: afterDef });
    const milState = await getMilitaryState(db, 'u1', 'p1', afterDef);
    expect(milState.defenses.find((d) => d.id === 'WATCHTOWER')?.owned).toBe(2);
  });

  it('updates polis defensive doctrine and dispatches/recalls expedition cleanly', async () => {
    await db.insert(schema.polisUnits).values({
      id: 'p1:HOPLITE',
      polisId: 'p1',
      unitId: 'HOPLITE',
      count: 30,
    });

    await setPolisDefensiveDoctrine(db, 'u1', 'p1', 'ARROW_VOLLEY');
    const snap = await syncPolisState('p1', { db, now: T0 });
    expect(snap?.defensiveDoctrine).toBe('ARROW_VOLLEY');
    expect(snap?.relics).toBe(2);

    const dispatched = await dispatchExpedition(
      db,
      'u1',
      {
        originPolisId: 'p1',
        missionType: 'ATTACK_PVE',
        doctrine: 'PHALANX',
        units: { HOPLITE: 10 },
        targetPoiId: 'poi-camp',
      },
      T0
    );
    expect(dispatched.expedition.status).toBe('OUTBOUND');

    // Units deducted atomically
    const [remaining] = await db
      .select()
      .from(schema.polisUnits)
      .where(eq(schema.polisUnits.id, 'p1:HOPLITE'));
    expect(remaining.count).toBe(20);

    // Recall mid-way and complete return
    const mid = new Date(T0.getTime() + 2000);
    const recalled = await recallExpedition(db, 'u1', dispatched.expedition.id, mid);
    expect(recalled.expedition.status).toBe('RECALLED');

    const afterReturn = new Date(new Date(recalled.expedition.returnAt!).getTime() + 1000);
    await syncUserExpeditions('u1', { db, now: afterReturn });

    const [restored] = await db
      .select()
      .from(schema.polisUnits)
      .where(eq(schema.polisUnits.id, 'p1:HOPLITE'));
    expect(restored.count).toBe(30);
  });

  it('resolves PvE attack & ruins lazily, schedules POI respawn, delivers cargo once (idempotent), and supports share tokens', async () => {
    await db.insert(schema.polisUnits).values({
      id: 'p1:HOPLITE',
      polisId: 'p1',
      unitId: 'HOPLITE',
      count: 60,
    });

    const beforeUsers = await db.select().from(schema.users).where(eq(schema.users.id, 'u1'));
    const beforeAmbrosia = beforeUsers[0].ambrosia;

    // Attack MONSTER_LAIR (grants relics + ambrosia)
    const exp = await dispatchExpedition(
      db,
      'u1',
      {
        originPolisId: 'p1',
        missionType: 'ATTACK_PVE',
        doctrine: 'PHALANX',
        units: { HOPLITE: 40 },
        targetPoiId: 'poi-lair',
      },
      T0
    );

    const arrivesAt = new Date(exp.expedition.arrivesAt);
    const afterArrival = new Date(arrivesAt.getTime() + 1000);

    const step1 = await syncUserExpeditions('u1', { db, now: afterArrival });
    expect(step1.resolvedOutbound).toBe(1);

    // Re-running arrival sync does NOT double-resolve
    const step1Dup = await syncUserExpeditions('u1', { db, now: afterArrival });
    expect(step1Dup.resolvedOutbound).toBe(0);

    const [afterExpRow] = await db
      .select()
      .from(schema.expeditions)
      .where(eq(schema.expeditions.id, exp.expedition.id));
    expect(afterExpRow.reportId).toBeTruthy();

    // Check POI respawn scheduled
    const [lairRow] = await db
      .select()
      .from(schema.worldPois)
      .where(eq(schema.worldPois.id, 'poi-lair'));
    expect(lairRow.respawnsAt).not.toBeNull();

    // Verify share token allows non-owner read, missing token rejects
    const report = await getCombatReportById(db, afterExpRow.reportId!, 'u1');
    const shared = await getCombatReportById(
      db,
      afterExpRow.reportId!,
      null,
      report.shareToken
    );
    expect(shared.id).toBe(report.id);
    await expect(
      getCombatReportById(db, afterExpRow.reportId!, 'other-user', 'bad-token')
    ).rejects.toMatchObject({ status: 403 });

    // Complete return delivery
    const afterReturn = new Date(afterExpRow.returnAt!.getTime() + 1000);
    const step2 = await syncUserExpeditions('u1', { db, now: afterReturn });
    expect(step2.completedReturns).toBe(1);

    const afterUsers = await db.select().from(schema.users).where(eq(schema.users.id, 'u1'));
    expect(afterUsers[0].ambrosia).toBeGreaterThan(beforeAmbrosia);
    expect(afterUsers[0].relics).toBeGreaterThan(2);

    const ambrosiaOnce = afterUsers[0].ambrosia;
    const relicsOnce = afterUsers[0].relics;

    // Idempotency: re-running return sync never double-credits loot
    const step2Dup = await syncUserExpeditions('u1', { db, now: afterReturn });
    expect(step2Dup.completedReturns).toBe(0);

    const afterUsersDup = await db.select().from(schema.users).where(eq(schema.users.id, 'u1'));
    expect(afterUsersDup[0].ambrosia).toBe(ambrosiaOnce);
    expect(afterUsersDup[0].relics).toBe(relicsOnce);

    // Lazy POI respawn clears respawnsAt once timestamp expires
    const afterRespawn = new Date(lairRow.respawnsAt!.getTime() + 1000);
    await syncRealmPoiRespawns('OLYMPUS', { db, now: afterRespawn });
    const [respawnedLair] = await db
      .select()
      .from(schema.worldPois)
      .where(eq(schema.worldPois.id, 'poi-lair'));
    expect(respawnedLair.respawnsAt).toBeNull();

    // Ruins exploration also works end-to-end
    const ruinsExp = await dispatchExpedition(
      db,
      'u1',
      {
        originPolisId: 'p1',
        missionType: 'EXPLORE_RUINS',
        doctrine: 'SWIFT_RAID',
        units: { HOPLITE: 10 },
        targetPoiId: 'poi-ruins',
      },
      afterRespawn
    );
    const ruinsDone = new Date(new Date(ruinsExp.expedition.returnAt!).getTime() + 1000);
    await syncUserExpeditions('u1', { db, now: ruinsDone });

    const [ruinsExpRow] = await db
      .select()
      .from(schema.expeditions)
      .where(eq(schema.expeditions.id, ruinsExp.expedition.id));
    expect(ruinsExpRow.status).toBe('COMPLETED');
    expect(ruinsExpRow.reportId).toBeTruthy();
  });
});
