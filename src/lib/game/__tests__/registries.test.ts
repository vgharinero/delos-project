import { describe, expect, it } from 'vitest';
import {
  ALL_BUILDINGS,
  ALL_DEVOTIONS,
  ALL_DIVINE_POWERS,
  ALL_ERAS,
  ALL_MAJOR_GODS,
  ALL_MINOR_GODS,
  ALL_POIS,
  ALL_REALMS,
  ALL_TECHS,
  BUILDING_REGISTRY,
  BuildingIdSchema,
  DEVOTION_REGISTRY,
  DevotionIdSchema,
  DIVINE_POWER_REGISTRY,
  DivinePowerIdSchema,
  getEraByNumber,
  getMinorGodsByEra,
  getRealmByCode,
  getTechsByBranch,
  MAJOR_GOD_REGISTRY,
  MINOR_GOD_REGISTRY,
  MinorGodIdSchema,
  POI_REGISTRY,
  PoiIdSchema,
  RealmIdSchema,
  STARTER_BUILDING_LEVELS,
  TECH_REGISTRY,
  TechIdSchema,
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
    expect(TechIdSchema.safeParse('HYPERDRIVE').success).toBe(false);
    expect(DevotionIdSchema.safeParse('DARK_RITUAL').success).toBe(false);
    expect(DivinePowerIdSchema.safeParse('METEOR_SWARM').success).toBe(false);
  });

  it('defines all 14 Science techs across the 3 canonical branches with valid prerequisites', () => {
    expect(ALL_TECHS).toHaveLength(14);
    expect(getTechsByBranch('economy_logistics').map((t) => t.id)).toEqual([
      'ARCHITECTURE',
      'AGRONOMY',
      'MINING',
      'LOGISTICS',
      'COLONIZATION',
    ]);
    expect(getTechsByBranch('warfare').map((t) => t.id)).toEqual([
      'BRONZE_METALLURGY',
      'PHALANX_TACTICS',
      'COMPOSITE_ARCHERY',
      'EQUESTRIAN_BREEDING',
      'SIEGE_ENGINEERING',
    ]);
    expect(getTechsByBranch('sea_watch').map((t) => t.id)).toEqual([
      'NAVAL_CARTOGRAPHY',
      'NAVAL_HULL',
      'ESPIONAGE',
      'WATCHTOWER_ORACLE',
    ]);

    for (const tech of ALL_TECHS) {
      for (const prereq of tech.prerequisites) {
        expect(TECH_REGISTRY[prereq.techId]).toBeDefined();
        expect(prereq.level).toBeLessThanOrEqual(
          TECH_REGISTRY[prereq.techId].maxLevel
        );
      }
    }
  });

  it('defines all 5 Devotion rites with faith-only costs and valid prerequisites', () => {
    expect(ALL_DEVOTIONS.map((d) => d.id)).toEqual([
      'TEMPLE_MYSTERIES',
      'SHRINE_ATTUNEMENT',
      'HEROIC_AWAKENING',
      'REALM_CROSSING_RITE',
      'TITAN_SLAYER_RITES',
    ]);
    expect(DEVOTION_REGISTRY.REALM_CROSSING_RITE.unlocksInterRealmCrossing).toBe(
      true
    );
    expect(DEVOTION_REGISTRY.REALM_CROSSING_RITE.minEra).toBe(3);
    expect(DEVOTION_REGISTRY.TITAN_SLAYER_RITES.minEra).toBe(4);
    for (const dev of ALL_DEVOTIONS) {
      expect(dev.baseFaithCost).toBeGreaterThan(0);
      for (const prereq of dev.prerequisites) {
        expect(DEVOTION_REGISTRY[prereq.devotionId]).toBeDefined();
      }
    }
  });

  it('defines all 12 Divine Powers in 1-to-1 parity with MinorGodRegistry', () => {
    expect(ALL_DIVINE_POWERS).toHaveLength(12);
    const seenMinorGods = new Set<string>();
    for (const minor of ALL_MINOR_GODS) {
      const power =
        DIVINE_POWER_REGISTRY[
          minor.divinePower.id as keyof typeof DIVINE_POWER_REGISTRY
        ];
      expect(power).toBeDefined();
      expect(power.minorGodId).toBe(minor.id);
      expect(power.era).toBe(minor.era);
      expect(power.faithCost).toBe(minor.divinePower.faithCost);
      expect(power.cooldownSeconds).toBe(minor.divinePower.cooldownSeconds);
      expect(power.durationSeconds).toBe(minor.divinePower.durationSeconds);
      seenMinorGods.add(power.minorGodId);
    }
    expect(seenMinorGods.size).toBe(12);
  });

  it('keeps Era I modifiers empty for backward compatibility and scales Eras II-IV', () => {
    expect(getEraByNumber(1).modifiers).toEqual([]);
    expect(getEraByNumber(1).ascendDurationSeconds).toBe(0);
    expect(getEraByNumber(2).modifiers.length).toBeGreaterThan(0);
    expect(getEraByNumber(3).modifiers.length).toBeGreaterThan(0);
    expect(getEraByNumber(4).modifiers.length).toBeGreaterThan(0);
    expect(getEraByNumber(2).ascendDurationSeconds).toBeLessThan(
      getEraByNumber(3).ascendDurationSeconds
    );
    expect(getEraByNumber(3).ascendDurationSeconds).toBeLessThan(
      getEraByNumber(4).ascendDurationSeconds
    );
  });
});
