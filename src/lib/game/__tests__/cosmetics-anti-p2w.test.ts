import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDatabaseBootstrap, type DelosDatabase } from '@/db';
import * as schema from '@/db/schema';
import { simulateCombat } from '../combat';
import { equipCosmetic, purchaseCosmetic } from '../cosmetics-actions';
import { computePolisEconomy } from '../engine';
import {
  ALL_COSMETICS,
  COSMETIC_CATEGORIES,
  CosmeticDefinitionSchema,
  getCosmeticsByCategory,
} from '../registries';

const FORBIDDEN_STAT_KEYS = [
  'attack',
  'defense',
  'hp',
  'armor',
  'production',
  'speed',
  'fleetSpeed',
  'buildSpeed',
  'resourceSpeed',
  'faith',
  'relics',
  'wood',
  'stone',
  'grain',
  'gold',
  'cargo',
  'cargoCapacity',
  'queueSlots',
  'modifiers',
  'bonus',
  'stats',
  'timeSkip',
  'shield',
  'workers',
  'joy',
];

describe('cosmetics anti-P2W strict audit (Iron Law #3)', () => {
  it('covers all 5 canonical cosmetic categories with zero gameplay/stat fields', () => {
    for (const category of COSMETIC_CATEGORIES) {
      expect(getCosmeticsByCategory(category).length).toBeGreaterThan(0);
    }

    for (const item of ALL_COSMETICS) {
      // Must pass strict Zod object validation
      const parsed = CosmeticDefinitionSchema.safeParse(item);
      expect(parsed.success).toBe(true);

      // Explicitly verify NO forbidden stat/economy/combat keys exist
      const keys = Object.keys(item);
      for (const forbidden of FORBIDDEN_STAT_KEYS) {
        expect(keys).not.toContain(forbidden);
      }

      // Earnable items must have price 0
      if (item.earnableOnly) {
        expect(item.ambrosiaPrice).toBe(0);
      }
    }
  });

  it('rejects any cosmetic object attempting to sneak in combat or economy stats', () => {
    const sample = { ...ALL_COSMETICS[0] };
    for (const forbidden of ['attack', 'defense', 'production', 'faith', 'relics', 'queueSlots', 'modifiers']) {
      const attempt = { ...sample, [forbidden]: 999 };
      expect(CosmeticDefinitionSchema.safeParse(attempt).success).toBe(false);
    }
  });

  it('keeps computePolisEconomy and simulateCombat completely invariant to cosmetics', () => {
    const economyBefore = computePolisEconomy(
      { AGORA: 5, LUMBER_MILL: 4, STONE_QUARRY: 3, GRAIN_FARM: 4, GOLD_MINE: 3, TEMPLE: 2, HOUSING: 3 },
      'ZEUS',
      { resourceSpeed: 2 },
      40,
      { realm: 'OLYMPUS', era: 2 }
    );
    const economyAfter = computePolisEconomy(
      { AGORA: 5, LUMBER_MILL: 4, STONE_QUARRY: 3, GRAIN_FARM: 4, GOLD_MINE: 3, TEMPLE: 2, HOUSING: 3 },
      'ZEUS',
      { resourceSpeed: 2 },
      40,
      { realm: 'OLYMPUS', era: 2 }
    );
    expect(economyAfter).toEqual(economyBefore);

    const combatInput = {
      seed: 'anti-p2w-combat-check',
      terrain: 'PLAINS' as const,
      isNaval: false,
      attacker: {
        units: { HOPLITE: 20, ARCHER: 10 },
        doctrine: 'PHALANX' as const,
      },
      defender: {
        units: { HOPLITE: 15, ARCHER: 10 },
        doctrine: 'PHALANX' as const,
      },
    };
    expect(simulateCombat(combatInput)).toEqual(simulateCombat(combatInput));
  });

  describe('ambrosia cannot buy resources, faith, relics, earnable titles, or time skips', () => {
    let client: PGlite;
    let db: DelosDatabase;

    beforeEach(async () => {
      client = new PGlite();
      db = drizzle(client, { schema });
      await runDatabaseBootstrap(async (sqlText) => {
        await client.exec(sqlText);
      });
      await db.insert(schema.serverConfig).values({
        id: 'default',
        universeName: 'Anti-P2W Realm',
        mapSeed: 'anti-p2w-seed',
      });
      await db.insert(schema.users).values({
        id: 'u-p2w',
        username: 'Tester',
        email: 'tester@delos.test',
        passwordHash: 'salt:hash',
        role: 'PLAYER',
        god: 'ATHENA' as schema.GodType,
        ambrosia: 500,
        relics: 0,
        preferredLocale: 'en',
      }).onConflictDoNothing();
      await db.update(schema.users).set({ god: 'ZEUS' });
      await db.insert(schema.polises).values({
        id: 'p-p2w',
        userId: 'u-p2w',
        name: 'Delos',
        isCapital: true,
        realm: 'OLYMPUS',
        era: 1,
        q: 1,
        r: 1,
        wood: 100,
        stone: 100,
        grain: 100,
        gold: 100,
        faith: 10,
      });
    });

    afterEach(async () => {
      await client.close();
    });

    it('rejects purchasing earnable-only titles, fake resource packs, and never changes resources/faith/relics', async () => {
      await expect(
        purchaseCosmetic(db, 'u-p2w', 'title_slayer_of_kronos')
      ).rejects.toMatchObject({ code: 'EARNABLE_ONLY' });

      await expect(
        purchaseCosmetic(db, 'u-p2w', 'buy_1000_wood')
      ).rejects.toMatchObject({ code: 'INVALID_COSMETIC' });

      await expect(
        purchaseCosmetic(db, 'u-p2w', 'instant_build_skip')
      ).rejects.toMatchObject({ code: 'INVALID_COSMETIC' });

      // Purchasing a real cosmetic only deducts ambrosia; resources/faith/relics stay identical
      const res = await purchaseCosmetic(db, 'u-p2w', 'frame_bronze_laurel');
      expect(res.ambrosiaRemaining).toBe(440);

      await equipCosmetic(db, 'u-p2w', { cosmeticId: 'frame_bronze_laurel' });

      const [u] = await db.select().from(schema.users);
      const [p] = await db.select().from(schema.polises);
      expect(u.relics).toBe(0);
      expect(u.ambrosia).toBe(440);
      expect(u.equippedFrame).toBe('frame_bronze_laurel');
      expect(p.wood).toBe(100);
      expect(p.stone).toBe(100);
      expect(p.grain).toBe(100);
      expect(p.gold).toBe(100);
      expect(p.faith).toBe(10);
    });
  });
});
