import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDatabaseBootstrap, type DelosDatabase } from '@/db';
import * as schema from '@/db/schema';
import { createAlliance, applyToAlliance, reviewAllianceApplication } from '../alliance-actions';
import {
  equipCosmetic,
  purchaseCosmetic,
  renamePolis,
  updatePolisNotes,
} from '../cosmetics-actions';
import {
  createForumPost,
  createForumThread,
  getForumThreadDetail,
  listForumThreads,
  moderateForumThread,
  updateForumPost,
} from '../forum-actions';
import { getLeaderboard, getPublicPlayerProfile } from '../leaderboard-actions';
import { extractRealmIslands, generateRealmGrid } from '../map-generator';
import { dispatchExpedition } from '../military-actions';
import { syncUserExpeditions } from '../sync';
import {
  getTitansOverview,
  spawnWorldTitan,
  syncWorldTitans,
} from '../titan-actions';

let client: PGlite;
let db: DelosDatabase;

const T0 = new Date('2026-10-01T12:00:00.000Z');
const MAP_SEED = 'slice5-e2e-seed';

let hexA = { q: 0, r: 0 };
let hexB = { q: 0, r: 0 };
let hexTitan = { q: 0, r: 0 };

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
  hexTitan = buildable[2];

  await db.insert(schema.serverConfig).values({
    id: 'default',
    universeName: 'Slice 5 Test Realm',
    mapSeed: MAP_SEED,
    resourceSpeed: 1,
    buildSpeed: 1,
    fleetSpeed: 10,
    universeMode: 'CONTINUOUS',
  });

  await db.insert(schema.users).values([
    {
      id: 'admin',
      username: 'Archon',
      email: 'archon@secret.test',
      passwordHash: 'salt:secret-hash',
      role: 'ADMIN',
      god: 'ZEUS',
      ambrosia: 500,
      relics: 0,
      preferredLocale: 'en',
      createdAt: T0,
    },
    {
      id: 'p1',
      username: 'Achilles',
      email: 'achilles@secret.test',
      passwordHash: 'salt:secret-hash',
      role: 'PLAYER',
      god: 'ZEUS',
      ambrosia: 250,
      relics: 2,
      preferredLocale: 'en',
      createdAt: T0,
    },
    {
      id: 'p2',
      username: 'Odysseus',
      email: 'odysseus@secret.test',
      passwordHash: 'salt:secret-hash',
      role: 'PLAYER',
      god: 'POSEIDON',
      ambrosia: 100,
      relics: 0,
      preferredLocale: 'es',
      createdAt: T0,
    },
  ]);

  await db.insert(schema.polises).values([
    {
      id: 'polis-1',
      userId: 'p1',
      name: 'Phthia',
      isCapital: true,
      realm: 'OLYMPUS' as const,
      era: 4 as const,
      defensiveDoctrine: 'FLANK_CHARGE' as const,
      q: hexA.q,
      r: hexA.r,
      wood: 5000,
      stone: 5000,
      grain: 10000,
      gold: 5000,
      faith: 200,
      notes: 'SECRET TACTICAL PLAN',
      lastSyncedAt: T0,
      createdAt: T0,
    },
    {
      id: 'polis-2',
      userId: 'p2',
      name: 'Ithaca',
      isCapital: true,
      realm: 'OLYMPUS' as const,
      era: 2 as const,
      defensiveDoctrine: 'SWIFT_RAID' as const,
      q: hexB.q,
      r: hexB.r,
      wood: 4000,
      stone: 4000,
      grain: 10000,
      gold: 4000,
      faith: 100,
      lastSyncedAt: T0,
      createdAt: T0,
    },
  ]);

  await db.insert(schema.buildings).values([
    { id: 'b1', polisId: 'polis-1', type: 'AGORA', level: 8 },
    { id: 'b2', polisId: 'polis-1', type: 'BARRACKS', level: 6 },
    { id: 'b3', polisId: 'polis-1', type: 'TEMPLE', level: 8 },
    { id: 'b4', polisId: 'polis-2', type: 'AGORA', level: 2 },
  ]);

  await db.insert(schema.userMinorGods).values([
    { id: 'mg1', userId: 'p1', era: 2, minorGodId: 'ATHENA', chosenAt: T0 },
    { id: 'mg2', userId: 'p1', era: 3, minorGodId: 'APOLLO', chosenAt: T0 },
    { id: 'mg3', userId: 'p1', era: 4, minorGodId: 'HEPHAESTUS', chosenAt: T0 },
  ]);

  await db.insert(schema.userDevotions).values([
    {
      id: 'dev-tsr',
      userId: 'p1',
      devotionId: 'TITAN_SLAYER_RITES',
      level: 3,
      updatedAt: T0,
    },
  ]);

  await db.insert(schema.polisUnits).values([
    { id: 'u1', polisId: 'polis-1', unitId: 'HOPLITE', count: 200 },
    { id: 'u2', polisId: 'polis-1', unitId: 'CATAPULT', count: 50 },
    { id: 'u3', polisId: 'polis-2', unitId: 'HOPLITE', count: 40 },
  ]);
}

describe('slice 5A PGlite E2E: forum, titans, leaderboard, cosmetics & QoL', () => {
  beforeEach(async () => {
    client = new PGlite();
    db = drizzle(client, { schema });
    await runDatabaseBootstrap(async (sqlText) => {
      await client.exec(sqlText);
    });
    await seedWorld();
  });

  afterEach(async () => {
    await client.close();
  });

  it('runs forum create/reply/embeds/moderation and alliance-private isolation', async () => {
    await createAlliance(db, 'p1', {
      name: 'Myrmidons',
      tag: 'MYRM',
      descriptionMd: 'Shield wall.',
    });

    // Non-admin cannot post announcements
    await expect(
      createForumThread(db, { id: 'p1', role: 'PLAYER' }, {
        category: 'ANNOUNCEMENTS',
        title: 'Fake News',
        bodyMd: 'Not allowed',
      })
    ).rejects.toMatchObject({ code: 'ANNOUNCEMENTS_ADMIN_ONLY' });

    // Admin creates announcement
    const ann = await createForumThread(db, { id: 'admin', role: 'ADMIN' }, {
      category: 'ANNOUNCEMENTS',
      title: 'Welcome to Delos',
      bodyMd: 'Titan approaches [[coord:1:01:5,6]] <script>alert(1)</script>',
    });
    expect(ann.firstPost.bodyMd).not.toContain('<script');
    expect(ann.firstPost.embeds.coords).toEqual(['1:01:5,6']);

    // Alliance private thread invisible to outsider p2
    const priv = await createForumThread(db, { id: 'p1', role: 'PLAYER' }, {
      category: 'ALLIANCE_PRIVATE',
      title: 'Titan Rally',
      bodyMd: 'Bring catapults. Report [[report:rep-99]].',
    });
    await expect(
      getForumThreadDetail(db, { id: 'p2', role: 'PLAYER' }, priv.thread.id)
    ).rejects.toMatchObject({ status: 403 });

    // Reply works in HALL_OF_BATTLES, author edit works, admin locks/pins/hides
    const battle = await createForumThread(db, { id: 'p1', role: 'PLAYER' }, {
      category: 'HALL_OF_BATTLES',
      title: 'Siege of Olympus',
      bodyMd: 'First chronicle',
    });
    const reply = await createForumPost(db, { id: 'p2', role: 'PLAYER' }, battle.thread.id, {
      bodyMd: 'Glorious strike!',
    });
    await updateForumPost(db, { id: 'p2', role: 'PLAYER' }, reply.id, {
      bodyMd: 'Glorious strike, edited!',
    });

    await moderateForumThread(db, { id: 'admin', role: 'ADMIN' }, battle.thread.id, {
      pinned: true,
      locked: true,
    });
    await expect(
      createForumPost(db, { id: 'p2', role: 'PLAYER' }, battle.thread.id, {
        bodyMd: 'Late reply',
      })
    ).rejects.toMatchObject({ code: 'THREAD_LOCKED' });

    const listing = await listForumThreads(db, { id: 'p2', role: 'PLAYER' }, {});
    expect(listing.threads.some((t) => t.id === priv.thread.id)).toBe(false);
    expect(listing.threads[0].id).toBe(battle.thread.id);
    expect(listing.threads[0].pinned).toBe(true);
  });

  it('spawns Titan, resolves ATTACK_TITAN strikes, defeats Titan, and distributes rewards idempotently once', async () => {
    const ally = await createAlliance(db, 'p1', {
      name: 'Titanslayer League',
      tag: 'TSL',
      descriptionMd: 'Hunters',
    });
    await applyToAlliance(db, 'p2', ally.alliance.id, 'Let me join');
    const apps = await db.select().from(schema.allianceApplications);
    await reviewAllianceApplication(db, 'p1', ally.alliance.id, apps[0].id, 'ACCEPT');

    const titan = await spawnWorldTitan(
      db,
      {
        titanKey: 'kronos',
        realm: 'OLYMPUS',
        q: hexTitan.q,
        r: hexTitan.r,
        maxHp: 5000,
        startsAt: new Date(T0.getTime() - 1000),
        endsAt: new Date(T0.getTime() + 60 * 60 * 1000),
      },
      T0
    );
    expect(titan.status).toBe('ACTIVE');

    // p2 hits first (smaller Era II army)
    const exp2 = await dispatchExpedition(
      db,
      'p2',
      {
        originPolisId: 'polis-2',
        missionType: 'ATTACK_TITAN',
        doctrine: 'PHALANX',
        units: { HOPLITE: 40 },
        targetTitanId: titan.id,
      },
      T0
    );

    const tAfterP2 = new Date(new Date(exp2.expedition.arrivesAt).getTime() + 1000);
    await syncUserExpeditions('p2', { db, now: tAfterP2 });

    // p1 delivers decisive Era IV blow with TITAN_SLAYER_RITES lv3
    const exp1 = await dispatchExpedition(
      db,
      'p1',
      {
        originPolisId: 'polis-1',
        missionType: 'ATTACK_TITAN',
        doctrine: 'PHALANX',
        units: { HOPLITE: 200, CATAPULT: 50 },
        targetTitanId: titan.id,
      },
      tAfterP2
    );

    const tAfterP1 = new Date(new Date(exp1.expedition.arrivesAt).getTime() + 1000);
    await syncUserExpeditions('p1', { db, now: tAfterP1 });

    // Capture balances right after defeat + first reward distribution
    const [p1After] = await db.select().from(schema.users).where(eq(schema.users.id, 'p1'));
    const [p2After] = await db.select().from(schema.users).where(eq(schema.users.id, 'p2'));
    const claimsAfterFirst = await db.select().from(schema.titanRewardsClaimed);
    const reports = await db.select().from(schema.combatReports);

    expect(reports.length).toBe(2);
    expect(claimsAfterFirst.length).toBe(2);
    expect(p1After.relics).toBeGreaterThan(2);
    expect(p1After.ambrosia).toBeGreaterThan(250);
    expect(p1After.glory).toBeGreaterThan(0);

    // Calling syncWorldTitans repeatedly MUST NEVER duplicate rewards
    await syncWorldTitans(db, tAfterP1);
    await syncWorldTitans(db, new Date(tAfterP1.getTime() + 60_000));
    await getTitansOverview(db, 'p1', tAfterP1);

    const [p1Again] = await db.select().from(schema.users).where(eq(schema.users.id, 'p1'));
    const [p2Again] = await db.select().from(schema.users).where(eq(schema.users.id, 'p2'));
    const claimsAgain = await db.select().from(schema.titanRewardsClaimed);

    expect(p1Again.relics).toBe(p1After.relics);
    expect(p1Again.ambrosia).toBe(p1After.ambrosia);
    expect(p1Again.glory).toBe(p1After.glory);
    expect(p2Again.relics).toBe(p2After.relics);
    expect(p2Again.ambrosia).toBe(p2After.ambrosia);
    expect(claimsAgain.length).toBe(2);

    // Top contributor unlocked the earnable slayer title cosmetic and can equip it
    await equipCosmetic(db, 'p1', { cosmeticId: 'title_slayer_of_kronos' });
    const [p1Titled] = await db.select().from(schema.users).where(eq(schema.users.id, 'p1'));
    expect(p1Titled.equippedTitle).toBe('title_slayer_of_kronos');

    const overview = await getTitansOverview(db, 'p1', tAfterP1);
    expect(overview.currentTitan?.status).toBe('DEFEATED');
    expect(overview.playerLeaderboard[0].userId).toBe('p1');
    expect(overview.allianceLeaderboard[0].allianceTag).toBe('TSL');
  });

  it('returns public leaderboard & profile without leaking secrets and supports cosmetics + polis QoL', async () => {
    await purchaseCosmetic(db, 'p1', 'skin_gilded_citadel');
    await equipCosmetic(db, 'p1', {
      cosmeticId: 'skin_gilded_citadel',
      polisId: 'polis-1',
    });
    await renamePolis(db, 'p1', 'polis-1', 'New Phthia');
    await updatePolisNotes(db, 'p1', 'polis-1', 'Watch northern pass');

    // Other player cannot rename or edit notes
    await expect(
      renamePolis(db, 'p2', 'polis-1', 'Hacked')
    ).rejects.toMatchObject({ status: 404 });

    const overall = await getLeaderboard(db, { category: 'overall', limit: 10 });
    expect('userId' in overall.entries[0] && overall.entries[0].userId).toBe('p1');

    const profile = await getPublicPlayerProfile(db, 'p1');
    expect(profile.pantheon.majorGod).toBe('ZEUS');
    expect(profile.pantheon.minorGods).toHaveLength(3);
    expect(profile.polises[0].name).toBe('New Phthia');
    expect(profile.polises[0].skinId).toBe('skin_gilded_citadel');

    // Strictly verify ZERO private fields leaked
    const serialized = JSON.stringify(profile);
    expect(serialized).not.toContain('secret-hash');
    expect(serialized).not.toContain('achilles@secret.test');
    expect(serialized).not.toContain('SECRET TACTICAL PLAN');
    expect(serialized).not.toContain('FLANK_CHARGE');
    expect(serialized).not.toContain('"wood"');
    expect(serialized).not.toContain('"faith"');
    expect(serialized).not.toContain('"HOPLITE"');
  });
});
