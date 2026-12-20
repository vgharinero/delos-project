import { describe, expect, it } from 'vitest';
import {
  axialToOffset,
  estimateTravelSeconds,
  extractRealmIslands,
  findSpawnHex,
  formatCanonicalCoord,
  formatReadableCoord,
  generateInitialPois,
  generateRealmGrid,
  getRealmIslands,
  hexDistance,
  hexKey,
  isLandTerrain,
  isValidCanonicalCoord,
  MAP_COLS,
  MAP_ROWS,
  offsetToAxial,
  OPEN_SEA_ISLAND_ID,
  parseCanonicalCoord,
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

  it('clusters connected land hexes deterministically into islands with 00 reserved for sea', () => {
    const gridA = generateRealmGrid('aegean-dawn-42', 'OLYMPUS');
    const islandsA = extractRealmIslands(gridA, 'OLYMPUS');
    const islandsB = getRealmIslands('aegean-dawn-42', 'OLYMPUS');

    expect(islandsA.length).toBeGreaterThan(0);
    expect(islandsA).toEqual(islandsB);

    const tileByKey = new Map(gridA.map((t) => [hexKey(t.q, t.r), t]));
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, -1],
      [-1, 1],
    ] as const;

    for (const tile of gridA) {
      if (!isLandTerrain(tile.terrain)) {
        expect(tile.islandId).toBe(OPEN_SEA_ISLAND_ID);
        expect(tile.islandName).toBeNull();
      } else {
        expect(tile.islandId).toMatch(/^\d{2,}$/);
        expect(tile.islandId).not.toBe(OPEN_SEA_ISLAND_ID);
        expect(tile.islandName).toBeTruthy();

        // Every adjacent land hex must share the exact same islandId
        for (const [dq, dr] of dirs) {
          const neighbor = tileByKey.get(hexKey(tile.q + dq, tile.r + dr));
          if (neighbor && isLandTerrain(neighbor.terrain)) {
            expect(neighbor.islandId).toBe(tile.islandId);
            expect(neighbor.islandName).toBe(tile.islandName);
          }
        }
      }
    }

    const totalLandTiles = gridA.filter((t) => isLandTerrain(t.terrain)).length;
    const clusteredLandTiles = islandsA.reduce((acc, i) => acc + i.size, 0);
    expect(clusteredLandTiles).toBe(totalLandTiles);
  });

  it('formats and parses canonical Reino:Isla:(q,r) coordinates cleanly', () => {
    expect(
      formatCanonicalCoord({ realm: 'OLYMPUS', islandId: '04', q: 12, r: -3 })
    ).toBe('1:04:(12,-3)');
    expect(
      formatCanonicalCoord({ realm: 'ATLANTIS', islandId: 0, q: 0, r: 0 })
    ).toBe('2:00:(0,0)');

    expect(parseCanonicalCoord('1:04:(12,-3)')).toEqual({
      realm: 'OLYMPUS',
      realmCode: 1,
      islandId: '04',
      q: 12,
      r: -3,
    });
    expect(parseCanonicalCoord('6:12:(-5,8)')).toEqual({
      realm: 'GARDEN_OF_HESPERIDES',
      realmCode: 6,
      islandId: '12',
      q: -5,
      r: 8,
    });
    expect(isValidCanonicalCoord('3:01:(4,2)')).toBe(true);
    expect(isValidCanonicalCoord('0:01:(4,2)')).toBe(false);
    expect(isValidCanonicalCoord('7:01:(4,2)')).toBe(false);
    expect(isValidCanonicalCoord('1:4:(4,2)')).toBe(false);
    expect(isValidCanonicalCoord('not-a-coord')).toBe(false);

    expect(
      formatReadableCoord({ realm: 'OLYMPUS', islandId: '04', q: 12, r: -3 }, 'Isla')
    ).toBe('OLY · Isla 04 · (12, -3)');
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
