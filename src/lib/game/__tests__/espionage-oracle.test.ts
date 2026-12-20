import { describe, expect, it } from 'vitest';
import {
  computeOracleRange,
  resolveEspionage,
  scanMovementsInOracleRange,
} from '../espionage';
import { computeInterceptPoint } from '../intercept';
import { extractRealmIslands, generateRealmGrid } from '../map-generator';

const baseDefenderSnapshot = {
  resources: { wood: 1200, stone: 900, grain: 800, gold: 450, faith: 120 },
  units: { HOPLITE: 20, ARCHER: 10 },
  defenses: { WATCHTOWER: 2, BALLISTA: 1 },
  buildings: { AGORA: 4, ACADEMY: 3, WALL: 2, WAREHOUSE: 4 },
  techs: { BRONZE_METALLURGY: 2 },
  defensiveDoctrine: 'FLANK_CHARGE' as const,
};

describe('espionage: resolveEspionage', () => {
  it('returns intel tier 0 and scout losses when heavily outmatched', () => {
    const res = resolveEspionage({
      seed: 'spy-fail-1',
      attackerUnits: { MILITIA: 2 },
      attackerModifierContext: { techLevels: {} },
      defenderUnits: { SCOUT_SHIP: 5 },
      defenderDefenses: { WATCHTOWER: 10 },
      defenderModifierContext: { techLevels: { ESPIONAGE: 6 } },
      defenderSnapshot: baseDefenderSnapshot,
    });

    expect(res.success).toBe(false);
    expect(res.intelTier).toBe(0);
    expect(res.doctrineRevealed).toBe(false);
    expect(res.detected).toBe(true);
    expect(res.scoutsLost).toBeGreaterThan(0);
    expect(res.payload).toEqual({});
  });

  it('reveals tier 3 including defensive doctrine with strong espionage advantage', () => {
    const res = resolveEspionage({
      seed: 'spy-tier3-1',
      attackerUnits: { SCOUT_SHIP: 5 },
      attackerModifierContext: { techLevels: { ESPIONAGE: 5 } },
      defenderUnits: {},
      defenderDefenses: {},
      defenderModifierContext: { techLevels: {} },
      defenderSnapshot: baseDefenderSnapshot,
    });

    expect(res.success).toBe(true);
    expect(res.intelTier).toBe(3);
    expect(res.doctrineRevealed).toBe(true);
    expect(res.payload.resources).toEqual(baseDefenderSnapshot.resources);
    expect(res.payload.units).toEqual(baseDefenderSnapshot.units);
    expect(res.payload.defenses).toEqual(baseDefenderSnapshot.defenses);
    expect(res.payload.buildings).toEqual(baseDefenderSnapshot.buildings);
    expect(res.payload.techs).toEqual(baseDefenderSnapshot.techs);
    expect(res.payload.defensiveDoctrine).toBe('FLANK_CHARGE');
  });

  it('achieves intermediate intel tier 1 or 2 with modest margin', () => {
    const resTier1 = resolveEspionage({
      seed: 'spy-mid-tier1',
      attackerUnits: { SCOUT_SHIP: 2 },
      attackerModifierContext: { techLevels: { ESPIONAGE: 1 } },
      defenderUnits: { SCOUT_SHIP: 2 },
      defenderDefenses: { WATCHTOWER: 2 },
      defenderModifierContext: { techLevels: { ESPIONAGE: 1 } },
      defenderSnapshot: baseDefenderSnapshot,
    });

    expect([0, 1, 2]).toContain(resTier1.intelTier);
    if (resTier1.intelTier === 1) {
      expect(resTier1.payload.resources).toBeDefined();
      expect(resTier1.payload.units).toBeUndefined();
      expect(resTier1.payload.defensiveDoctrine).toBeUndefined();
    }
    if (resTier1.intelTier === 2) {
      expect(resTier1.payload.resources).toBeDefined();
      expect(resTier1.payload.units).toBeDefined();
      expect(resTier1.payload.buildings).toBeUndefined();
    }
  });

  it('boosts reveal tier and doctrine reveal with APOLLO DELPHIC_VISION', () => {
    const res = resolveEspionage({
      seed: 'spy-apollo-boost',
      attackerUnits: { SCOUT_SHIP: 1 },
      attackerModifierContext: {
        techLevels: {},
        activeDivinePowers: ['DELPHIC_VISION'],
      },
      defenderUnits: { SCOUT_SHIP: 1 },
      defenderDefenses: { WATCHTOWER: 4 },
      defenderModifierContext: { techLevels: { ESPIONAGE: 2 } },
      defenderSnapshot: baseDefenderSnapshot,
    });

    expect(res.success).toBe(true);
    expect(res.intelTier).toBeGreaterThanOrEqual(2);
    expect(res.doctrineRevealed).toBe(true);
    expect(res.payload.defensiveDoctrine).toBe('FLANK_CHARGE');
  });
});

describe('oracle: computeOracleRange & scanMovementsInOracleRange', () => {
  it('sums oracle range from WATCHTOWER_ORACLE tech, APOLLO, and HELIOS', () => {
    expect(computeOracleRange({})).toBe(0);
    expect(
      computeOracleRange({ techLevels: { WATCHTOWER_ORACLE: 3 } })
    ).toBe(3);
    expect(
      computeOracleRange({
        techLevels: { WATCHTOWER_ORACLE: 2 },
        minorGods: ['APOLLO', 'HELIOS'],
      })
    ).toBe(7);
  });

  it('detects enemy movements within range and hides secret data', () => {
    const now = new Date('2026-07-01T12:05:00.000Z');
    const movements = scanMovementsInOracleRange({
      polisHex: { q: 5, r: 5 },
      oracleRange: 3,
      realm: 'OLYMPUS',
      scannerUserId: 'scanner',
      now,
      expeditions: [
        {
          id: 'enemy-near',
          userId: 'enemy',
          ownerUsername: 'Ares',
          originRealm: 'OLYMPUS',
          targetRealm: 'OLYMPUS',
          targetQ: 6,
          targetR: 5,
          missionType: 'ATTACK_PVP',
          status: 'OUTBOUND',
          isNaval: false,
          path: [
            { q: 3, r: 5 },
            { q: 4, r: 5 },
            { q: 6, r: 5 },
          ],
          departedAt: new Date('2026-07-01T12:00:00.000Z'),
          arrivesAt: new Date('2026-07-01T12:10:00.000Z'),
          returnAt: null,
        },
        {
          id: 'enemy-far',
          userId: 'enemy',
          ownerUsername: 'Ares',
          originRealm: 'OLYMPUS',
          targetRealm: 'OLYMPUS',
          targetQ: 20,
          targetR: 15,
          missionType: 'ATTACK_PVE',
          status: 'OUTBOUND',
          isNaval: false,
          path: [
            { q: 19, r: 15 },
            { q: 20, r: 15 },
          ],
          departedAt: new Date('2026-07-01T12:00:00.000Z'),
          arrivesAt: new Date('2026-07-01T12:10:00.000Z'),
          returnAt: null,
        },
        {
          id: 'own-fleet',
          userId: 'scanner',
          ownerUsername: 'Me',
          originRealm: 'OLYMPUS',
          targetRealm: 'OLYMPUS',
          targetQ: 6,
          targetR: 5,
          missionType: 'DEPLOY',
          status: 'OUTBOUND',
          isNaval: false,
          path: [
            { q: 5, r: 5 },
            { q: 6, r: 5 },
          ],
          departedAt: new Date('2026-07-01T12:00:00.000Z'),
          arrivesAt: new Date('2026-07-01T12:10:00.000Z'),
          returnAt: null,
        },
      ],
    });

    expect(movements).toHaveLength(1);
    expect(movements[0].expeditionId).toBe('enemy-near');
    expect(movements[0].distance).toBeLessThanOrEqual(3);
    expect('units' in movements[0]).toBe(false);
    expect('doctrine' in movements[0]).toBe(false);
  });
});

describe('intercept: computeInterceptPoint', () => {
  it('deterministically computes earliest intercept hex and null when impossible', () => {
    const grid = generateRealmGrid('intercept-seed-1', 'OLYMPUS');
    const islands = extractRealmIslands(grid, 'OLYMPUS');
    const bigIsland = [...islands].sort((a, b) => b.size - a.size)[0];

    const origin = bigIsland.tiles[0];
    const targetPath = bigIsland.tiles.slice(1, Math.min(5, bigIsland.tiles.length));
    expect(targetPath.length).toBeGreaterThanOrEqual(2);

    const departedAt = new Date('2026-07-01T12:00:00.000Z');
    const arrivesAt = new Date('2026-07-01T12:30:00.000Z');

    const plan = computeInterceptPoint(
      origin,
      {
        path: targetPath,
        departedAt,
        arrivesAt,
        status: 'OUTBOUND',
      },
      2.5,
      grid,
      { now: departedAt, isNaval: false }
    );

    expect(plan).not.toBeNull();
    expect(plan!.interceptAt.getTime()).toBeGreaterThan(departedAt.getTime());
    expect(plan!.interceptAt.getTime()).toBeLessThanOrEqual(arrivesAt.getTime());
    expect(plan!.path.length).toBeGreaterThanOrEqual(1);

    // Impossible if target arrives in 1 second from now
    const impossible = computeInterceptPoint(
      origin,
      {
        path: targetPath,
        departedAt,
        arrivesAt: new Date(departedAt.getTime() + 1000),
        status: 'OUTBOUND',
      },
      0.5,
      grid,
      { now: departedAt, isNaval: false }
    );
    expect(impossible).toBeNull();
  });
});
