import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDatabaseBootstrap, type DelosDatabase } from '@/db';
import * as schema from '@/db/schema';
import {
  ascendPolisEra,
  cancelDevotionResearch,
  cancelScienceResearch,
  castDivinePower,
  getProgressionState,
  startDevotionResearch,
  startScienceResearch,
} from '../progression-actions';
import { syncPolisState, syncUserProgression } from '../sync';

let client: PGlite;
let db: DelosDatabase;

const T0 = new Date('2026-06-01T12:00:00.000Z');

async function seedUserAndTwoPolises() {
  await db.insert(schema.serverConfig).values({
    id: 'default',
    universeName: 'Test Delos',
    mapSeed: 'test-seed',
    resourceSpeed: 1,
    buildSpeed: 1,
    fleetSpeed: 1,
  });

  await db.insert(schema.users).values({
    id: 'u1',
    username: 'Nikias',
    email: 'nikias@delos.test',
    passwordHash: 'salt:hash',
    role: 'PLAYER',
    god: 'DEMETER', // Era 2 choices: PERSEPHONE / HERMES
    ambrosia: 50,
    preferredLocale: 'en',
  });

  await db.insert(schema.polises).values([
    {
      id: 'p1',
      userId: 'u1',
      name: 'Capital',
      isCapital: true,
      realm: 'ELYSIAN_FIELDS',
      era: 1,
      q: 1,
      r: 1,
      wood: 5000,
      stone: 5000,
      grain: 5000,
      gold: 5000,
      faith: 200,
      lastSyncedAt: T0,
    },
    {
      id: 'p2',
      userId: 'u1',
      name: 'Colony',
      isCapital: false,
      realm: 'ELYSIAN_FIELDS',
      era: 1,
      q: 2,
      r: 1,
      wood: 5000,
      stone: 5000,
      grain: 5000,
      gold: 5000,
      faith: 200,
      lastSyncedAt: T0,
    },
  ]);

  const baseBuildings = [
    { type: 'AGORA' as const, level: 3 },
    { type: 'HOUSING' as const, level: 4 },
    { type: 'WAREHOUSE' as const, level: 5 },
    { type: 'LUMBER_MILL' as const, level: 2 },
    { type: 'STONE_QUARRY' as const, level: 2 },
    { type: 'GRAIN_FARM' as const, level: 4 },
    { type: 'GOLD_MINE' as const, level: 2 },
    { type: 'ACADEMY' as const, level: 3 },
    { type: 'TEMPLE' as const, level: 3 },
  ];

  await db.insert(schema.buildings).values([
    ...baseBuildings.map((b) => ({
      id: `p1:${b.type}`,
      polisId: 'p1',
      type: b.type,
      level: b.level,
    })),
    ...baseBuildings.map((b) => ({
      id: `p2:${b.type}`,
      polisId: 'p2',
      type: b.type,
      level: b.level,
    })),
  ]);
}

describe('progression zero-cron sync & atomic actions (PGlite)', () => {
  beforeEach(async () => {
    client = new PGlite();
    await runDatabaseBootstrap(async (sql) => {
      await client.exec(sql);
    });
    db = drizzle(client, { schema });
    await seedUserAndTwoPolises();
  });

  afterEach(async () => {
    await client.close();
  });

  it('ascends 1st polis with minor god choice and makes 2nd polis inherit it immutably', async () => {
    // Missing minor god choice on 1st ascent fails
    await expect(ascendPolisEra(db, 'u1', 'p1', null, T0)).rejects.toMatchObject({
      code: 'MINOR_GOD_CHOICE_REQUIRED',
      status: 400,
    });

    // Invalid choice fails
    await expect(ascendPolisEra(db, 'u1', 'p1', 'ATHENA', T0)).rejects.toMatchObject({
      code: 'INVALID_MINOR_GOD_CHOICE',
      status: 400,
    });

    // Valid 1st ascent selects PERSEPHONE and deducts resources atomically
    const first = await ascendPolisEra(db, 'u1', 'p1', 'PERSEPHONE', T0);
    expect(first.era).toBe(2);
    expect(first.chosenMinorGod).toEqual({ era: 2, minorGodId: 'PERSEPHONE' });
    expect(first.polis.era).toBe(2);
    expect(first.polis.resources.wood).toBe(4600);
    expect(first.polis.minorGods).toEqual(['PERSEPHONE']);

    // 2nd polis cannot swap to HERMES
    await expect(ascendPolisEra(db, 'u1', 'p2', 'HERMES', T0)).rejects.toMatchObject({
      code: 'MINOR_GOD_ALREADY_CHOSEN',
      status: 409,
    });

    // 2nd polis ascends cleanly without specifying minorGodId
    const second = await ascendPolisEra(db, 'u1', 'p2', null, T0);
    expect(second.era).toBe(2);
    expect(second.chosenMinorGod).toBeNull();
    expect(second.polis.minorGods).toEqual(['PERSEPHONE']);
  });

  it('supports simultaneous Science + Devotion dual queue, cancel refunds, and lazy completion', async () => {
    await ascendPolisEra(db, 'u1', 'p1', 'PERSEPHONE', T0);

    const beforeGrainRate = (await syncPolisState('p1', { db, now: T0 }))!.ratesPerHour
      .grain;
    const beforeFaithRate = (await syncPolisState('p1', { db, now: T0 }))!.ratesPerHour
      .faith;

    // Start 1 Science + 1 Devotion concurrently
    const sci = await startScienceResearch(db, 'u1', 'p1', 'AGRONOMY', T0);
    const dev = await startDevotionResearch(db, 'u1', 'p1', 'TEMPLE_MYSTERIES', T0);
    expect(sci.queueItem.track).toBe('science');
    expect(dev.queueItem.track).toBe('devotion');

    // Second item on same track is rejected
    await expect(
      startScienceResearch(db, 'u1', 'p1', 'MINING', T0)
    ).rejects.toMatchObject({ code: 'QUEUE_FULL', status: 409 });
    await expect(
      startDevotionResearch(db, 'u1', 'p1', 'TEMPLE_MYSTERIES', T0)
    ).rejects.toMatchObject({ code: 'QUEUE_FULL', status: 409 });

    // Cancel and verify 80% refunds
    const canceledSci = await cancelScienceResearch(db, 'u1', sci.queueItem.id, T0);
    expect(canceledSci.refunded.wood).toBe(Math.floor(120 * 0.8));

    const canceledDev = await cancelDevotionResearch(db, 'u1', dev.queueItem.id, T0);
    expect(canceledDev.refundedFaith).toBe(Math.floor(90 * 0.8));

    // Re-queue both and advance clock past both completion timestamps
    const sci2 = await startScienceResearch(db, 'u1', 'p1', 'AGRONOMY', T0);
    const dev2 = await startDevotionResearch(db, 'u1', 'p1', 'TEMPLE_MYSTERIES', T0);

    const laterMs = Math.max(
      new Date(sci2.queueItem.completesAt).getTime(),
      new Date(dev2.queueItem.completesAt).getTime()
    );
    const afterCompletion = new Date(laterMs + 5000);

    const syncedPolis = await syncPolisState('p1', { db, now: afterCompletion });
    expect(syncedPolis!.researchQueue).toHaveLength(0);
    expect(syncedPolis!.ratesPerHour.grain).toBeGreaterThan(beforeGrainRate);
    expect(syncedPolis!.ratesPerHour.faith).toBeGreaterThan(beforeFaithRate);

    const prog = await syncUserProgression('u1', { db, now: afterCompletion });
    expect(prog.techLevels.AGRONOMY).toBe(1);
    expect(prog.devotionLevels.TEMPLE_MYSTERIES).toBe(1);
  });

  it('enforces shared account cooldown on divine powers and accrues mid-offline expiration accurately', async () => {
    await ascendPolisEra(db, 'u1', 'p1', 'PERSEPHONE', T0);
    await ascendPolisEra(db, 'u1', 'p2', null, T0);

    const baseSnap = await syncPolisState('p1', { db, now: T0 });
    const baseGrainRate = baseSnap!.ratesPerHour.grain;

    // Cast SPRING_HARVEST (duration 2h, cooldown 4h, cost 70 faith, grain x1.35)
    const cast = await castDivinePower(db, 'u1', 'p1', 'SPRING_HARVEST', T0);
    expect(cast.polis.resources.faith).toBe(200 - 70);
    expect(cast.polis.ratesPerHour.grain).toBeCloseTo(baseGrainRate * 1.35, 1);

    // Account-shared cooldown blocks casting on p2
    await expect(
      castDivinePower(db, 'u1', 'p2', 'SPRING_HARVEST', T0)
    ).rejects.toMatchObject({ code: 'ON_COOLDOWN', status: 409 });

    // Record grain right after cast
    const [p1AfterCast] = await db
      .select()
      .from(schema.polises)
      .where(eq(schema.polises.id, 'p1'));

    // Advance 3 hours: 2h WITH SPRING_HARVEST (1.35x) + 1h WITHOUT (1.0x)
    const T3h = new Date(T0.getTime() + 3 * 3600 * 1000);
    const after3h = await syncPolisState('p1', { db, now: T3h });

    // Active buff is now lazily removed; rate returns to base
    expect(after3h!.activeDivinePowers).toHaveLength(0);
    expect(after3h!.ratesPerHour.grain).toBeCloseTo(baseGrainRate, 1);

    const expectedGrainGain =
      Math.round(baseGrainRate * 1.35 * 100) / 100 * 2 + baseGrainRate * 1;
    const actualGrainGain = after3h!.resources.grain - p1AfterCast.grain;
    expect(Math.abs(actualGrainGain - expectedGrainGain)).toBeLessThanOrEqual(2);

    // At T+3h cooldown (4h) is still active in getProgressionState
    const progAt3h = await getProgressionState(db, 'u1', 'p1', T3h);
    const springAt3h = progAt3h.divinePowers.find((p) => p.id === 'SPRING_HARVEST');
    expect(springAt3h?.onCooldown).toBe(true);

    // At T+4h+1s cooldown is lazily cleaned up and power is castable again
    const T4h = new Date(T0.getTime() + 4 * 3600 * 1000 + 1000);
    const progAt4h = await getProgressionState(db, 'u1', 'p1', T4h);
    const springAt4h = progAt4h.divinePowers.find((p) => p.id === 'SPRING_HARVEST');
    expect(springAt4h?.onCooldown).toBe(false);
  });
});
