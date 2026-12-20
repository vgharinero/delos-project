import { describe, expect, it } from 'vitest';
import {
  ALL_BUILDINGS,
  ALL_ERAS,
  ALL_MAJOR_GODS,
  ALL_MINOR_GODS,
  ALL_POIS,
  ALL_REALMS,
  BUILDING_REGISTRY,
  BuildingIdSchema,
  getEraByNumber,
  getMinorGodsByEra,
  getRealmByCode,
  MAJOR_GOD_REGISTRY,
  MINOR_GOD_REGISTRY,
  MinorGodIdSchema,
  POI_REGISTRY,
  PoiIdSchema,
  RealmIdSchema,
  STARTER_BUILDING_LEVELS,
} from '../registries';

describe('data-driven Zod registries', () => {
  it('defines all 14 core buildings across the 4 categories with valid prerequisites', () => {
    expect(ALL_BUILDINGS).toHaveLength(14);

    expect(BUILDING_REGISTRY.HOUSING).toBeDefined();
    expect(BUILDING_REGISTRY.ACADEMY).toBeDefined();
    expect(BUILDING_REGISTRY.MARKET).toBeDefined();
    expect(BUILDING_REGISTRY.WALL).toBeDefined();

    const categories = new Set(ALL_BUILDINGS.map((b) => b.category));
    expect(categories).toEqual(new Set(['resource', 'civic', 'knowledge', 'military']));

    // Warehouse anti-loot protection sits inside canon 15-20% range
    expect(BUILDING_REGISTRY.WAREHOUSE.protectedStorageRatio).toBeGreaterThanOrEqual(0.15);
    expect(BUILDING_REGISTRY.WAREHOUSE.protectedStorageRatio).toBeLessThanOrEqual(0.2);

    // Housing is the primary Workers capacity driver
    expect(BUILDING_REGISTRY.HOUSING.workersCapacityPerLevel).toBeGreaterThan(
      BUILDING_REGISTRY.AGORA.workersCapacityPerLevel
    );
    expect(BUILDING_REGISTRY.HOUSING.starterLevel).toBe(1);
    expect(STARTER_BUILDING_LEVELS.HOUSING).toBe(1);
    expect(STARTER_BUILDING_LEVELS.ACADEMY).toBe(0);
    expect(STARTER_BUILDING_LEVELS.MARKET).toBe(0);
    expect(STARTER_BUILDING_LEVELS.WALL).toBe(0);

    // Prerequisites match canon
    expect(BUILDING_REGISTRY.MARKET.prerequisites).toEqual([
      { type: 'AGORA', level: 2 },
      { type: 'WAREHOUSE', level: 2 },
    ]);
    expect(BUILDING_REGISTRY.WALL.prerequisites).toEqual([
      { type: 'STONE_QUARRY', level: 2 },
      { type: 'BARRACKS', level: 1 },
    ]);
    expect(BUILDING_REGISTRY.ACADEMY.prerequisites).toEqual([
      { type: 'AGORA', level: 1 },
    ]);
    expect(BUILDING_REGISTRY.SHIPYARD.prerequisites).toEqual([
      { type: 'BARRACKS', level: 2 },
    ]);
  });

  it('defines the 4 canonical Eras in order', () => {
    expect(ALL_ERAS.map((e) => e.id)).toEqual([
      'ARCHAIC',
      'CLASSICAL',
      'HEROIC',
      'MYTHIC',
    ]);
    expect(getEraByNumber(1).grantsMinorGodChoice).toBe(false);
    expect(getEraByNumber(2).grantsMinorGodChoice).toBe(true);
    expect(getEraByNumber(3).unlocksInterRealmTravel).toBe(true);
    expect(getEraByNumber(4).unlocksTitans).toBe(true);
  });

  it('defines 6 Major Gods and 12 Minor Gods with balanced 2-per-Era pairings (3 appearances each)', () => {
    expect(ALL_MAJOR_GODS).toHaveLength(6);
    expect(ALL_MINOR_GODS).toHaveLength(12);
    expect(getMinorGodsByEra(2)).toHaveLength(4);
    expect(getMinorGodsByEra(3)).toHaveLength(4);
    expect(getMinorGodsByEra(4)).toHaveLength(4);

    const appearances = new Map<string, number>();

    for (const major of ALL_MAJOR_GODS) {
      for (const era of [2, 3, 4] as const) {
        const [choiceA, choiceB] = major.minorGodChoices[era];
        expect(choiceA).not.toBe(choiceB);
        expect(MINOR_GOD_REGISTRY[choiceA].era).toBe(era);
        expect(MINOR_GOD_REGISTRY[choiceB].era).toBe(era);

        appearances.set(choiceA, (appearances.get(choiceA) ?? 0) + 1);
        appearances.set(choiceB, (appearances.get(choiceB) ?? 0) + 1);
      }
    }

    for (const minor of ALL_MINOR_GODS) {
      expect(appearances.get(minor.id)).toBe(3);
      expect(minor.divinePower.faithCost).toBeGreaterThan(0);
      expect(minor.mythicUnitId.length).toBeGreaterThan(0);
    }

    expect(MAJOR_GOD_REGISTRY.ZEUS.minorGodChoices[2]).toEqual(['ATHENA', 'HERMES']);
    expect(MAJOR_GOD_REGISTRY.HESTIA.minorGodChoices[4]).toEqual(['HECATE', 'HELIOS']);
  });

  it('defines 6 Realms numbered 1-6 and 5 POIs including REALM_BASTION', () => {
    expect(ALL_REALMS).toHaveLength(6);
    expect(ALL_REALMS.map((r) => r.code)).toEqual([1, 2, 3, 4, 5, 6]);
    const shortCodes = new Set(ALL_REALMS.map((r) => r.shortCode));
    expect(shortCodes.size).toBe(6);
    expect(getRealmByCode(1)?.id).toBe('OLYMPUS');
    expect(getRealmByCode(6)?.id).toBe('GARDEN_OF_HESPERIDES');
    expect(getRealmByCode(9)).toBeNull();

    expect(ALL_POIS.map((p) => p.id).sort()).toEqual([
      'ANCIENT_RUINS',
      'BARBARIAN_CAMP',
      'MONSTER_LAIR',
      'REALM_BASTION',
      'SACRED_SHRINE',
    ]);
    expect(POI_REGISTRY.REALM_BASTION.conquerable).toBe(true);
    expect(POI_REGISTRY.REALM_BASTION.requiresAllianceAcs).toBe(true);
    expect(POI_REGISTRY.SACRED_SHRINE.conquerable).toBe(true);
  });

  it('rejects unknown entity IDs via Zod schemas', () => {
    expect(BuildingIdSchema.safeParse('SPACE_PORT').success).toBe(false);
    expect(MinorGodIdSchema.safeParse('THOR').success).toBe(false);
    expect(RealmIdSchema.safeParse('VALHALLA').success).toBe(false);
    expect(PoiIdSchema.safeParse('UNKNOWN_POI').success).toBe(false);
  });
});
