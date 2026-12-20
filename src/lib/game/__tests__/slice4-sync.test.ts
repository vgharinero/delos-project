import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDatabaseBootstrap, type DelosDatabase } from '@/db';
import * as schema from '@/db/schema';
import {
  applyToAlliance,
  contributeToAllianceTreasury,
  createAlliance,
  createAllianceSacGroup,
  getAllianceDetail,
  reviewAllianceApplication,
  setAllianceDiplomacy,
} from '../alliance-actions';
import {
  acceptMarketOffer,
  cancelMarketOffer,
  createMarketOffer,
  executeNpcMarketExchange,
} from '../market-actions';
import { extractRealmIslands, generateRealmGrid } from '../map-generator';
import { dispatchExpedition } from '../military-actions';
import {
  ensureRealmTerritoriesSeeded,
  expireStaleMarketOffers,
  syncPolisState,
  syncUserExpeditions,
} from '../sync';
import { getRealmTerritoriesSummary } from '../territory-actions';

let client: PGlite;
let db: DelosDatabase;

const T0 = new Date('2026-08-01T12:00:00.000Z');
const MAP_SEED = 'slice4-e2e-seed';

let hexA = { q: 0, r: 0 };
let hexB = { q: 0, r: 0 };
let hexC = { q: 0, r: 0 };

async function seedWorld() {
  const grid = generateRealmGrid(MAP_SEED, 'OLYMPUS');
  const islands = extractRealmIslands(grid, 'OLYMPUS');
  const bigIsland = [...islands].sort((a, b) => b.size - a.size)[0];
  const buildable = bigIsland.tiles.filter((pt) => {
    const t = grid.find((g) => g.q === pt.q && g.r === pt.r);
    return t?.buildable;
  });

  hexA = buildable[0];
  hexB = buildable[1];
  hexC = buildable[2];

  await db.insert(schema.serverConfig).values({
    id: 'default',
    universeName: 'Slice 4 Test Realm',
    mapSeed: MAP_SEED,
    resourceSpeed: 1,
    buildSpeed: 1,
    fleetSpeed: 5,
    marketMinRatio: 0.5,
    marketMaxRatio: 2.0,
    npcDailyCapPerMarketLevel: 500,
    antiPushingMaxDailyGift: 2000,
  });

  await db.insert(schema.users).values([
    {
      id: 'u1',
      username: 'Pericles',
      email: 'pericles@delos.test',
      passwordHash: 'salt:hash',
      role: 'PLAYER',
      god: 'ZEUS',
      ambrosia: 50,
      relics: 0,
      preferredLocale: 'en',
      createdAt: T0,
    },
    {
      id: 'u2',
      username: 'Alcibiades',
      email: 'alcibiades@delos.test',
      passwordHash: 'salt:hash',
      role: 'PLAYER',
      god: 'POSEIDON',
      ambrosia: 50,
      relics: 0,
      preferredLocale: 'en',
      createdAt: T0,
    },
    {
      id: 'u3',
      username: 'Brasidas',
      email: 'brasidas@delos.test',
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
      id: 'p1',
      userId: 'u1',
      name: 'Athens',
      isCapital: true,
      realm: 'OLYMPUS',
      era: 2,
      q: hexA.q,
      r: hexA.r,
      wood: 5000,
      stone: 5000,
      grain: 8000,
      gold: 5000,
      faith: 100,
      lastSyncedAt: T0,
    },
    {
      id: 'p2',
      userId: 'u2',
      name: 'Piraeus',
      isCapital: true,
      realm: 'OLYMPUS',
      era: 2,
      q: hexB.q,
      r: hexB.r,
      wood: 5000,
      stone: 5000,
      grain: 8000,
      gold: 5000,
      faith: 100,
      lastSyncedAt: T0,
    },
    {
      id: 'p3',
      userId: 'u3',
      name: 'Sparta',
      isCapital: true,
      realm: 'OLYMPUS',
      era: 2,
      q: hexC.q,
      r: hexC.r,
      wood: 5000,
      stone: 5000,
      grain: 8000,
      gold: 5000,
      faith: 100,
      lastSyncedAt: T0,
    },
  ]);

  for (const pid of ['p1', 'p2', 'p3']) {
    await db.insert(schema.buildings).values([
      { id: `${pid}:AGORA`, polisId: pid, type: 'AGORA', level: 2 },
      { id: `${pid}:HOUSING`, polisId: pid, type: 'HOUSING', level: 4 },
      { id: `${pid}:WAREHOUSE`, polisId: pid, type: 'WAREHOUSE', level: 10 },
      { id: `${pid}:TEMPLE`, polisId: pid, type: 'TEMPLE', level: 2 },
      { id: `${pid}:MARKET`, polisId: pid, type: 'MARKET', level: 1 },
      { id: `${pid}:BARRACKS`, polisId: pid, type: 'BARRACKS', level: 3 },
      { id: `${pid}:SHIPYARD`, polisId: pid, type: 'SHIPYARD', level: 2 },
    ]);
  }
}

describe('Slice 4A E2E (PGlite): alliances, market escrow/NPC, shrines, SAC', () => {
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

  it('creates zero new pgEnums', async () => {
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
  });

  it('handles alliance create, sanitized markdown, apply/accept, diplomacy, and treasury', async () => {
    const { alliance: delian } = await createAlliance(
      db,
      'u1',
      {
        name: 'Delian League',
        tag: 'del',
        descriptionMd: '# Charter\n<script>alert(1)</script>\n[[coord:1:01:2,3]]',
      },
      T0
    );
    expect(delian.tag).toBe('DEL');
    expect(delian.descriptionMd).not.toContain('<script');
    expect(delian.descriptionMd).toContain('# Charter');

    const { alliance: pelop } = await createAlliance(
      db,
      'u3',
      { name: 'Peloponnesian League', tag: 'PEL' },
      T0
    );

    const { application } = await applyToAlliance(
      db,
      'u2',
      delian.id,
      'Ready to sail!',
      T0
    );
    const review = await reviewAllianceApplication(
      db,
      'u1',
      delian.id,
      application.id,
      'ACCEPT',
      T0
    );
    expect(review.status).toBe('ACCEPTED');

    await setAllianceDiplomacy(db, 'u1', delian.id, pelop.id, 'WAR', T0);
    const contrib = await contributeToAllianceTreasury(
      db,
      'u2',
      delian.id,
      { polisId: 'p2', wood: 300, gold: 100 },
      T0
    );
    expect(contrib.treasury.wood).toBe(300);
    expect(contrib.treasury.gold).toBe(100);

    const detail = await getAllianceDetail(db, delian.id, 'u1');
    expect(detail.members).toHaveLength(2);
    expect(detail.diplomacy).toHaveLength(1);
    expect(detail.diplomacy[0].status).toBe('WAR');
  });

  it('handles market escrow create/cancel/expire/accept convoy delivery & NPC daily cap', async () => {
    // Escrow create + cancel refunds seller
    const { offer: cancelOffer } = await createMarketOffer(
      db,
      'u1',
      {
        sellerPolisId: 'p1',
        offerResource: 'wood',
        offerAmount: 500,
        requestResource: 'stone',
        requestAmount: 500,
      },
      T0
    );
    let [p1Row] = await db.select().from(schema.polises).where(eq(schema.polises.id, 'p1'));
    expect(p1Row.wood).toBe(4500);

    await cancelMarketOffer(db, 'u1', cancelOffer.id, T0);
    [p1Row] = await db.select().from(schema.polises).where(eq(schema.polises.id, 'p1'));
    expect(p1Row.wood).toBe(5000);

    // Escrow expire lazily refunds seller
    const { offer: expireOffer } = await createMarketOffer(
      db,
      'u1',
      {
        sellerPolisId: 'p1',
        offerResource: 'grain',
        offerAmount: 400,
        requestResource: 'wood',
        requestAmount: 400,
      },
      T0
    );
    const expiredCount = await expireStaleMarketOffers(
      db,
      new Date(new Date(expireOffer.expiresAt).getTime() + 1000)
    );
    expect(expiredCount).toBe(1);
    [p1Row] = await db.select().from(schema.polises).where(eq(schema.polises.id, 'p1'));
    expect(p1Row.grain).toBe(8000);

    // Escrow accept dispatches merchant convoys and delivers resources atomically
    const { offer: tradeOffer } = await createMarketOffer(
      db,
      'u1',
      {
        sellerPolisId: 'p1',
        offerResource: 'wood',
        offerAmount: 600,
        requestResource: 'gold',
        requestAmount: 600,
      },
      T0
    );
    const accepted = await acceptMarketOffer(db, 'u2', tradeOffer.id, 'p2', T0);
    expect(accepted.status).toBe('ACCEPTED');

    const afterArrival = new Date(new Date(accepted.arrivesAt).getTime() + 1000);
    await syncUserExpeditions('u1', { db, now: afterArrival });
    await syncUserExpeditions('u2', { db, now: afterArrival });

    const [p1After] = await db.select().from(schema.polises).where(eq(schema.polises.id, 'p1'));
    const [p2After] = await db.select().from(schema.polises).where(eq(schema.polises.id, 'p2'));
    expect(p1After.gold).toBe(5600);
    expect(p2After.wood).toBe(5600);

    // Idempotent second sync does NOT double-credit
    await syncUserExpeditions('u1', { db, now: afterArrival });
    await syncUserExpeditions('u2', { db, now: afterArrival });
    const [p1Dup] = await db.select().from(schema.polises).where(eq(schema.polises.id, 'p1'));
    expect(p1Dup.gold).toBe(5600);

    // NPC swap honors daily cap (MARKET lvl 1 -> 500 cap)
    const npcOk = await executeNpcMarketExchange(
      db,
      'u3',
      {
        polisId: 'p3',
        giveResource: 'wood',
        giveAmount: 500,
        receiveResource: 'gold',
      },
      T0
    );
    expect(npcOk.receiveAmount).toBe(200);
    await expect(
      executeNpcMarketExchange(
        db,
        'u3',
        {
          polisId: 'p3',
          giveResource: 'wood',
          giveAmount: 100,
          receiveResource: 'gold',
        },
        T0
      )
    ).rejects.toMatchObject({ code: 'NPC_DAILY_CAP_EXCEEDED' });

    // TRANSPORT through dispatchExpedition tracks transfer_ledger and enforces anti-pushing
    // Give u3 higher points than u2 so u2 -> u3 is a lower->higher push direction
    await db
      .update(schema.buildings)
      .set({ level: 10 })
      .where(and(eq(schema.buildings.polisId, 'p3'), eq(schema.buildings.type, 'AGORA')));

    await dispatchExpedition(
      db,
      'u2',
      {
        originPolisId: 'p2',
        missionType: 'TRANSPORT',
        doctrine: 'SWIFT_RAID',
        units: {},
        targetPolisId: 'p3',
        cargo: { wood: 1500 },
      },
      T0
    );

    const ledgerRows = await db
      .select()
      .from(schema.transferLedger)
      .where(
        and(
          eq(schema.transferLedger.senderUserId, 'u2'),
          eq(schema.transferLedger.receiverUserId, 'u3')
        )
      );
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0].amountValue).toBe(1500);

    // Second gift pushes past antiPushingMaxDailyGift (1500 + 600 > 2000) -> rejected
    await expect(
      dispatchExpedition(
        db,
        'u2',
        {
          originPolisId: 'p2',
          missionType: 'TRANSPORT',
          doctrine: 'SWIFT_RAID',
          units: {},
          targetPolisId: 'p3',
          cargo: { wood: 600 },
        },
        T0
      )
    ).rejects.toMatchObject({ code: 'ANTI_PUSHING_LIMIT' });
  });

  it('captures a SACRED_SHRINE, boosts owner Faith rate, and resolves a joint SAC battle once', async () => {
    await ensureRealmTerritoriesSeeded('OLYMPUS', { db, mapSeed: MAP_SEED });
    const summary = await getRealmTerritoriesSummary(db, 'OLYMPUS', MAP_SEED);
    const shrine = summary.territories.find((t) => t.type === 'SACRED_SHRINE')!;
    const bastion = summary.territories.find((t) => t.type === 'REALM_BASTION')!;
    expect(shrine).toBeTruthy();
    expect(bastion).toBeTruthy();

    // Baseline faith rate before holding shrine
    const beforeSnap = await syncPolisState('p1', { db, now: T0 });
    const baseFaithRate = beforeSnap!.ratesPerHour.faith;

    // Give armies + ships (in case shrine/bastion is on another island)
    await db.insert(schema.polisUnits).values([
      { id: 'p1:HOPLITE', polisId: 'p1', unitId: 'HOPLITE', count: 120 },
      { id: 'p1:BIREME', polisId: 'p1', unitId: 'BIREME', count: 20 },
      { id: 'p1:TRANSPORT_GALLEY', polisId: 'p1', unitId: 'TRANSPORT_GALLEY', count: 20 },
      { id: 'p2:HOPLITE', polisId: 'p2', unitId: 'HOPLITE', count: 120 },
      { id: 'p2:BIREME', polisId: 'p2', unitId: 'BIREME', count: 20 },
      { id: 'p2:TRANSPORT_GALLEY', polisId: 'p2', unitId: 'TRANSPORT_GALLEY', count: 20 },
    ]);

    // Capture shrine solo
    const capExp = await dispatchExpedition(
      db,
      'u1',
      {
        originPolisId: 'p1',
        missionType: 'CAPTURE_TERRITORY',
        doctrine: 'PHALANX',
        units: { HOPLITE: 60, BIREME: 5, TRANSPORT_GALLEY: 10 },
        targetTerritoryId: shrine.id,
      },
      T0
    );
    const capDone = new Date(new Date(capExp.expedition.arrivesAt).getTime() + 1000);
    await syncUserExpeditions('u1', { db, now: capDone });

    const [shrineAfter] = await db
      .select()
      .from(schema.worldTerritories)
      .where(eq(schema.worldTerritories.id, shrine.id));
    expect(shrineAfter.ownerUserId).toBe('u1');

    // Economy now reflects active shrine Faith bonus!
    const afterSnap = await syncPolisState('p1', { db, now: capDone });
    expect(afterSnap!.ratesPerHour.faith).toBeGreaterThan(baseFaithRate);

    // Create alliance + add u2 + launch joint ATTACK_SAC against REALM_BASTION
    const { alliance } = await createAlliance(
      db,
      'u1',
      { name: 'Hegemons', tag: 'HEG' },
      capDone
    );
    const { application } = await applyToAlliance(db, 'u2', alliance.id, '', capDone);
    await reviewAllianceApplication(db, 'u1', alliance.id, application.id, 'ACCEPT', capDone);

    // Compute rough ETA window 5 min ahead (or use wide tolerance)
    const windowArrivesAt = new Date(capDone.getTime() + 3 * 60 * 1000);
    const { sacGroup } = await createAllianceSacGroup(
      db,
      'u1',
      alliance.id,
      {
        missionType: 'ATTACK_SAC',
        targetType: 'territory',
        targetId: bastion.id,
        windowArrivesAt,
      },
      capDone
    );

    const sac1 = await dispatchExpedition(
      db,
      'u1',
      {
        originPolisId: 'p1',
        missionType: 'ATTACK_SAC',
        doctrine: 'PHALANX',
        units: { HOPLITE: 50, BIREME: 5, TRANSPORT_GALLEY: 8 },
        sacGroupId: sacGroup.id,
      },
      capDone
    );
    const sac2 = await dispatchExpedition(
      db,
      'u2',
      {
        originPolisId: 'p2',
        missionType: 'ATTACK_SAC',
        doctrine: 'PHALANX',
        units: { HOPLITE: 80, BIREME: 5, TRANSPORT_GALLEY: 10 },
        sacGroupId: sacGroup.id,
      },
      capDone
    );

    const resolveAt = new Date(
      Math.max(
        new Date(sac1.expedition.arrivesAt).getTime(),
        new Date(sac2.expedition.arrivesAt).getTime(),
        windowArrivesAt.getTime()
      ) + 1000
    );

    // Trigger sync from u1 -> resolves BOTH allies in ONE joint battle!
    await syncUserExpeditions('u1', { db, now: resolveAt });
    // Second sync from u2 is idempotent (no duplicate reports/resolution)
    const u2Dup = await syncUserExpeditions('u2', { db, now: resolveAt });
    expect(u2Dup.resolvedOutbound).toBe(0);

    const [groupRow] = await db
      .select()
      .from(schema.sacGroups)
      .where(eq(schema.sacGroups.id, sacGroup.id));
    expect(groupRow.status).toBe('RESOLVED');

    const sacReports = await db
      .select()
      .from(schema.combatReports)
      .where(
        and(
          eq(schema.combatReports.missionType, 'ATTACK_SAC'),
          eq(schema.combatReports.targetType, 'territory')
        )
      );
    expect(sacReports).toHaveLength(2);
    expect(new Set(sacReports.map((r) => r.seed)).size).toBe(1);
    expect(new Set(sacReports.map((r) => r.attackerUserId))).toEqual(
      new Set(['u1', 'u2'])
    );

    const [bastionAfter] = await db
      .select()
      .from(schema.worldTerritories)
      .where(eq(schema.worldTerritories.id, bastion.id));
    expect(bastionAfter.ownerAllianceId).toBe(alliance.id);
  });
});
