import { describe, expect, it } from 'vitest';
import {
  advanceResources,
  canAffordCost,
  canMeetPrerequisites,
  computePolisEconomy,
  getUpgradeCost,
  getUpgradeDurationSeconds,
} from '../engine';
import { STARTER_BUILDING_LEVELS } from '../constants';

describe('game economy engine', () => {
  it('computes workers, joy bonus, and god multipliers accurately', () => {
    const zeusEcon = computePolisEconomy(
      STARTER_BUILDING_LEVELS,
      'ZEUS',
      { resourceSpeed: 1 },
      25
    );
    const heraEcon = computePolisEconomy(
      STARTER_BUILDING_LEVELS,
      'HERA',
      { resourceSpeed: 1 },
      25
    );

    // Starter buildings: Lumber 1 (4w), Stone 1 (5w), Grain 1 (2w, +1j), Agora 1 (0w, +2j), Warehouse 1 (1w) => 12 workers
    expect(zeusEcon.constraints.workers.used).toBe(12);
    expect(zeusEcon.constraints.workers.efficiency).toBe(1);

    // Zeus has +15% gold vs Hera +5% gold (offset slightly by Hera's higher joy bonus)
    expect(zeusEcon.ratesPerHour.faith).toBeGreaterThan(heraEcon.ratesPerHour.faith);
    expect(heraEcon.constraints.joy.current).toBeGreaterThan(
      zeusEcon.constraints.joy.current
    );
  });

  it('scales resource production linearly with server resourceSpeed', () => {
    const x1 = computePolisEconomy(STARTER_BUILDING_LEVELS, 'DEMETER', {
      resourceSpeed: 1,
    });
    const x25 = computePolisEconomy(STARTER_BUILDING_LEVELS, 'DEMETER', {
      resourceSpeed: 25,
    });

    expect(Math.abs(x25.ratesPerHour.grain - x1.ratesPerHour.grain * 25)).toBeLessThan(0.2);
    expect(Math.abs(x25.ratesPerHour.wood - x1.ratesPerHour.wood * 25)).toBeLessThan(0.2);
  });

  it('reduces worker efficiency when labor demand exceeds max workers', () => {
    const overloaded = computePolisEconomy(
      {
        LUMBER_MILL: 15, // 60 workers
        STONE_QUARRY: 15, // 75 workers
        GOLD_MINE: 10, // 60 workers
        AGORA: 1,
        GRAIN_FARM: 1,
      },
      'ZEUS',
      { resourceSpeed: 1 }
    );

    expect(overloaded.constraints.workers.used).toBeGreaterThan(
      overloaded.constraints.workers.max
    );
    expect(overloaded.constraints.workers.efficiency).toBeLessThan(1);
    expect(overloaded.constraints.workers.efficiency).toBeGreaterThanOrEqual(0.35);
  });

  it('advances resources preserving sub-integer fractions and clamping to capacity', () => {
    const initial = {
      wood: 100,
      woodFraction: 0.4,
      stone: 100,
      stoneFraction: 0,
      grain: 1995,
      grainFraction: 0,
      gold: 50,
      goldFraction: 0,
      faith: 10,
      faithFraction: 0,
    };

    const rates = { wood: 10, stone: 1.5, grain: 100, gold: 0, faith: 2 };
    const caps = { wood: 2000, stone: 2000, grain: 2000, gold: 2000, faith: 200 };

    // 30 minutes = 0.5 hours => wood +5.4 (5 whole + 0.4), stone +0.75 (0 whole + 0.75), grain clamped to 2000
    const next = advanceResources(initial, rates, caps, 1_800_000);
    expect(next.wood).toBe(105);
    expect(next.woodFraction).toBeCloseTo(0.4, 4);
    expect(next.stone).toBe(100);
    expect(next.stoneFraction).toBeCloseTo(0.75, 4);
    expect(next.grain).toBe(2000);
    expect(next.grainFraction).toBe(0);
    expect(next.faith).toBe(11);
  });

  it('computes exponential upgrade costs, prerequisites, and crazy-server duration clamp', () => {
    const cost1 = getUpgradeCost('LUMBER_MILL', 1);
    const cost2 = getUpgradeCost('LUMBER_MILL', 2);
    expect(cost2.wood).toBeGreaterThan(cost1.wood);

    expect(canMeetPrerequisites('SHIPYARD', { BARRACKS: 1 })).toBe(false);
    expect(canMeetPrerequisites('SHIPYARD', { BARRACKS: 2 })).toBe(true);

    const crazyTime = getUpgradeDurationSeconds('LUMBER_MILL', 1, 'HESTIA', 100, 1);
    expect(crazyTime).toBe(3);

    expect(
      canAffordCost({ wood: 500, stone: 400, grain: 500, gold: 150 }, cost1)
    ).toBe(true);
  });
});
