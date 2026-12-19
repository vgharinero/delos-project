import { describe, expect, it } from 'vitest';
import {
  axialToOffset,
  estimateTravelSeconds,
  findSpawnHex,
  generateInitialPois,
  generateRealmGrid,
  hexDistance,
  hexKey,
  MAP_COLS,
  MAP_ROWS,
  offsetToAxial,
} from '../map-generator';

describe('procedural hex archipelago generator', () => {
  it('generates deterministic realm grids with both sea and buildable island hexes', () => {
    const gridA = generateRealmGrid('aegean-dawn-42', 'OLYMPUS');
    const gridB = generateRealmGrid('aegean-dawn-42', 'OLYMPUS');
    const gridOtherRealm = generateRealmGrid('aegean-dawn-42', 'ATLANTIS');

    expect(gridA).toHaveLength(MAP_COLS * MAP_ROWS);
    expect(gridA).toEqual(gridB);
    expect(gridA.map((t) => t.terrain)).not.toEqual(
      gridOtherRealm.map((t) => t.terrain)
    );

    const seaCount = gridA.filter(
      (t) => t.terrain === 'DEEP_SEA' || t.terrain === 'COASTAL_SEA'
    ).length;
    const buildableCount = gridA.filter((t) => t.buildable).length;

    expect(seaCount).toBeGreaterThan(50);
    expect(buildableCount).toBeGreaterThan(20);
  });

  it('converts between offset and axial coordinates losslessly and computes hex distance', () => {
    const axial = offsetToAxial(7, 9);
    const offset = axialToOffset(axial.q, axial.r);
    expect(offset).toEqual({ col: 7, row: 9 });

    expect(hexDistance({ q: 0, r: 0 }, { q: 0, r: 0 })).toBe(0);
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2);
    expect(hexDistance({ q: 1, r: 1 }, { q: 4, r: 1 })).toBe(3);
  });

  it('applies Poseidon fleet speed bonus in transit time estimates', () => {
    const zeusTime = estimateTravelSeconds(5, 1, 'ZEUS');
    const poseidonTime = estimateTravelSeconds(5, 1, 'POSEIDON');
    expect(poseidonTime).toBeLessThan(zeusTime);
  });

  it('finds unoccupied buildable spawn hexes and deterministic POIs', () => {
    const pois = generateInitialPois('seed-123', 'OLYMPUS', 'normal');
    expect(pois).toHaveLength(10);

    const occupied = new Set(pois.map((p) => hexKey(p.q, p.r)));
    const spawn = findSpawnHex('seed-123', 'OLYMPUS', occupied, 'Agamemnon');
    expect(occupied.has(hexKey(spawn.q, spawn.r))).toBe(false);
  });
});
