import { describe, expect, it } from 'vitest';
import {
  extractRealmIslands,
  generateRealmGrid,
  hexKey,
  isLandTerrain,
} from '../map-generator';
import {
  computeTransitPlan,
  computeTravelGrainCost,
  findHexPath,
  INTER_REALM_DISTANCE_BONUS,
} from '../pathfinding';

describe('deterministic hex pathfinding & transit plans', () => {
  const seed = 'delos-path-test-seed';
  const grid = generateRealmGrid(seed, 'OLYMPUS');
  const islands = extractRealmIslands(grid, 'OLYMPUS');
  const tileByKey = new Map(grid.map((t) => [hexKey(t.q, t.r), t]));

  it('plots deterministic land-only march on the same island with no boats required', () => {
    const bigIsland = [...islands].sort((a, b) => b.size - a.size)[0];
    expect(bigIsland.size).toBeGreaterThanOrEqual(3);

    const origin = bigIsland.tiles[0];
    const target = bigIsland.tiles[bigIsland.tiles.length - 1];

    const run1 = findHexPath(grid, origin, target, { hasShips: false });
    const run2 = findHexPath(grid, origin, target, { hasShips: false });

    expect(run1).toEqual(run2);
    expect(run1.ok).toBe(true);
    if (!run1.ok) return;

    expect(run1.isNaval).toBe(false);
    expect(run1.crossedSea).toBe(false);
    expect(run1.path[0]).toEqual(origin);
    expect(run1.path[run1.path.length - 1]).toEqual(target);
    expect(run1.distance).toBe(run1.path.length - 1);

    for (const pt of run1.path) {
      const tile = tileByKey.get(hexKey(pt.q, pt.r));
      expect(tile).toBeDefined();
      expect(isLandTerrain(tile!.terrain)).toBe(true);
      expect(tile!.islandId).toBe(bigIsland.islandId);
    }
  });

  it('blocks cross-island route without ships and succeeds with naval route when ships are present', () => {
    expect(islands.length).toBeGreaterThanOrEqual(2);
    const origin = islands[0].tiles[0];
    const target = islands[1].tiles[0];

    const blocked = findHexPath(grid, origin, target, { hasShips: false });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.reason).toBe('NAVAL_TRANSPORT_REQUIRED');
    }

    const naval = findHexPath(grid, origin, target, { hasShips: true });
    expect(naval.ok).toBe(true);
    if (!naval.ok) return;

    expect(naval.isNaval).toBe(true);
    expect(naval.crossedSea).toBe(true);
    expect(naval.originIslandId).not.toBe(naval.targetIslandId);
    expect(naval.path[0]).toEqual(origin);
    expect(naval.path[naval.path.length - 1]).toEqual(target);
  });

  it('computes transit duration using slowest unit speed, fleetSpeed, god modifiers, and grain cost', () => {
    const bigIsland = [...islands].sort((a, b) => b.size - a.size)[0];
    const origin = bigIsland.tiles[0];
    const target = bigIsland.tiles[bigIsland.tiles.length - 1];

    const fastArmy = computeTransitPlan({
      seed,
      originRealm: 'OLYMPUS',
      targetRealm: 'OLYMPUS',
      origin,
      target,
      fleetUnits: { HIPPEIS: 5 },
      fleetSpeed: 1,
      godId: 'ZEUS',
    });
    const slowArmy = computeTransitPlan({
      seed,
      originRealm: 'OLYMPUS',
      targetRealm: 'OLYMPUS',
      origin,
      target,
      fleetUnits: { HIPPEIS: 5, CATAPULT: 1 },
      fleetSpeed: 1,
      godId: 'ZEUS',
    });
    const boostedServer = computeTransitPlan({
      seed,
      originRealm: 'OLYMPUS',
      targetRealm: 'OLYMPUS',
      origin,
      target,
      fleetUnits: { HIPPEIS: 5, CATAPULT: 1 },
      fleetSpeed: 5,
      godId: 'POSEIDON',
    });

    expect(fastArmy.ok && slowArmy.ok && boostedServer.ok).toBe(true);
    if (!fastArmy.ok || !slowArmy.ok || !boostedServer.ok) return;

    expect(slowArmy.durationSeconds).toBeGreaterThan(fastArmy.durationSeconds);
    expect(boostedServer.durationSeconds).toBeLessThan(slowArmy.durationSeconds);
    expect(slowArmy.grainCost).toBeGreaterThan(fastArmy.grainCost);
    expect(fastArmy.grainCost).toBe(
      computeTravelGrainCost({ HIPPEIS: 5 }, fastArmy.distance)
    );
  });

  it('handles cross-realm voyages with ships and rejects without ships', () => {
    const origin = islands[0].tiles[0];
    const atlantisGrid = generateRealmGrid(seed, 'ATLANTIS');
    const atlantisLand = atlantisGrid.find((t) => isLandTerrain(t.terrain))!;

    const noShips = computeTransitPlan({
      seed,
      originRealm: 'OLYMPUS',
      targetRealm: 'ATLANTIS',
      origin,
      target: { q: atlantisLand.q, r: atlantisLand.r },
      fleetUnits: { HOPLITE: 5 },
      fleetSpeed: 1,
      godId: 'ZEUS',
    });
    expect(noShips.ok).toBe(false);

    const withShips = computeTransitPlan({
      seed,
      originRealm: 'OLYMPUS',
      targetRealm: 'ATLANTIS',
      origin,
      target: { q: atlantisLand.q, r: atlantisLand.r },
      fleetUnits: { HOPLITE: 5, TRANSPORT_GALLEY: 1, BIREME: 2 },
      fleetSpeed: 1,
      godId: 'POSEIDON',
    });
    expect(withShips.ok).toBe(true);
    if (!withShips.ok) return;

    expect(withShips.isCrossRealm).toBe(true);
    expect(withShips.isNaval).toBe(true);
    expect(withShips.distance).toBeGreaterThanOrEqual(INTER_REALM_DISTANCE_BONUS);
  });
});
