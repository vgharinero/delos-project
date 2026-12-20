import { describe, expect, it } from 'vitest';
import {
  COLONIZATION_FOUNDING_COST,
  computePolisCap,
  validateColonization,
} from '../colonize';

const baseParams = {
  basePolisCap: 2,
  maxPolisCap: 8,
  ownedPolisCount: 1,
  originRealm: 'OLYMPUS' as const,
  originTile: { islandId: '01' },
  targetRealm: 'OLYMPUS' as const,
  targetTile: { buildable: true, islandId: '01' },
  isOccupied: false,
  units: { HOPLITE: 5 },
  resources: { ...COLONIZATION_FOUNDING_COST },
  techLevels: {},
  devotionLevels: {},
  isNavalPath: false,
};

describe('colonize: 3-tier progression & rules', () => {
  it('scales polis cap with COLONIZATION tech and clamps to maxPolisCap', () => {
    expect(
      computePolisCap({ basePolisCap: 2, maxPolisCap: 8, techLevels: {} })
    ).toBe(2);
    expect(
      computePolisCap({
        basePolisCap: 2,
        maxPolisCap: 8,
        techLevels: { COLONIZATION: 3 },
      })
    ).toBe(5);
    expect(
      computePolisCap({
        basePolisCap: 2,
        maxPolisCap: 6,
        techLevels: { COLONIZATION: 6 },
      })
    ).toBe(6);
  });

  it('allows same-island Era I land colonization without COLONY_SHIP', () => {
    const res = validateColonization(baseParams);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.tier).toBe('same_island');
      expect(res.requiresColonyShip).toBe(false);
    }
  });

  it('requires COLONY_SHIP for cross-island colonization in the same realm', () => {
    const fail = validateColonization({
      ...baseParams,
      targetTile: { buildable: true, islandId: '02' },
      isNavalPath: true,
      units: { TRANSPORT_GALLEY: 1, HOPLITE: 5 },
    });
    expect(fail.ok).toBe(false);
    if (!fail.ok) expect(fail.errorCode).toBe('COLONY_SHIP_REQUIRED');

    const ok = validateColonization({
      ...baseParams,
      targetTile: { buildable: true, islandId: '02' },
      isNavalPath: true,
      units: { COLONY_SHIP: 1 },
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.tier).toBe('cross_island');
      expect(ok.requiresColonyShip).toBe(true);
    }
  });

  it('requires REALM_CROSSING_RITE devotion and COLONY_SHIP for cross-realm colonization', () => {
    const noRite = validateColonization({
      ...baseParams,
      targetRealm: 'ATLANTIS',
      targetTile: { buildable: true, islandId: '01' },
      isNavalPath: true,
      units: { COLONY_SHIP: 1 },
    });
    expect(noRite.ok).toBe(false);
    if (!noRite.ok) expect(noRite.errorCode).toBe('REALM_CROSSING_LOCKED');

    const noShip = validateColonization({
      ...baseParams,
      targetRealm: 'ATLANTIS',
      targetTile: { buildable: true, islandId: '01' },
      isNavalPath: true,
      devotionLevels: { REALM_CROSSING_RITE: 1 },
      units: { TRANSPORT_GALLEY: 1, HOPLITE: 2 },
    });
    expect(noShip.ok).toBe(false);
    if (!noShip.ok) expect(noShip.errorCode).toBe('COLONY_SHIP_REQUIRED');

    const ok = validateColonization({
      ...baseParams,
      targetRealm: 'ATLANTIS',
      targetTile: { buildable: true, islandId: '01' },
      isNavalPath: true,
      devotionLevels: { REALM_CROSSING_RITE: 1 },
      units: { COLONY_SHIP: 1 },
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.tier).toBe('cross_realm');
      expect(ok.requiresColonyShip).toBe(true);
    }
  });

  it('rejects polis cap, unbuildable tile, occupied hex, and insufficient resources', () => {
    const cap = validateColonization({ ...baseParams, ownedPolisCount: 2 });
    expect(cap.ok).toBe(false);
    if (!cap.ok) expect(cap.errorCode).toBe('POLIS_CAP_REACHED');

    const unbuildable = validateColonization({
      ...baseParams,
      targetTile: { buildable: false, islandId: '01' },
    });
    expect(unbuildable.ok).toBe(false);
    if (!unbuildable.ok) expect(unbuildable.errorCode).toBe('INVALID_TILE');

    const occupied = validateColonization({ ...baseParams, isOccupied: true });
    expect(occupied.ok).toBe(false);
    if (!occupied.ok) expect(occupied.errorCode).toBe('HEX_OCCUPIED');

    const broke = validateColonization({
      ...baseParams,
      resources: { wood: 10, stone: 10, grain: 10, gold: 10 },
    });
    expect(broke.ok).toBe(false);
    if (!broke.ok) expect(broke.errorCode).toBe('INSUFFICIENT_RESOURCES');
  });
});
