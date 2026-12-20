import { describe, expect, it } from 'vitest';
import {
  ALL_DEFENSES,
  ALL_DOCTRINES,
  ALL_MAJOR_GODS,
  ALL_MINOR_GODS,
  ALL_UNITS,
  DEFENSE_REGISTRY,
  DefenseIdSchema,
  DOCTRINE_REGISTRY,
  DoctrineIdSchema,
  getDoctrineMatchupMultiplier,
  getUnitByMinorGod,
  getUnitsByFamily,
  getUnitsByMajorGod,
  TECH_REGISTRY,
  UNIT_REGISTRY,
  UnitIdSchema,
  DEVOTION_REGISTRY,
} from '../registries';
import {
  canAffordMilitaryCost,
  computeFleetCapacity,
  getRecruitmentCost,
  getUnitDurationSeconds,
  validateDefensePrerequisites,
  validateUnitPrerequisites,
} from '../military';

describe('military data-driven registries & prerequisite validation', () => {
  it('defines all human, hero, mythic (6 major + 12 minor), and naval units cleanly', () => {
    expect(getUnitsByFamily('human').map((u) => u.id)).toEqual([
      'MILITIA',
      'HOPLITE',
      'ARCHER',
      'HIPPEIS',
      'BATTERING_RAM',
      'CATAPULT',
    ]);

    expect(getUnitsByFamily('hero').map((u) => u.id)).toEqual([
      'CHAMPION',
      'ORACLE_CAPTAIN',
      'DEMIGOD',
    ]);

    expect(getUnitsByFamily('naval').map((u) => u.id)).toEqual([
      'SCOUT_SHIP',
      'TRANSPORT_GALLEY',
      'BIREME',
      'TRIREME',
      'FIRE_SHIP',
      'COLONY_SHIP',
    ]);

    // Every hero costs relics, requires Era III+, and requires HEROIC_AWAKENING
    for (const hero of getUnitsByFamily('hero')) {
      expect(hero.minEra).toBeGreaterThanOrEqual(3);
      expect(hero.cost.relics).toBeGreaterThan(0);
      expect(
        hero.prerequisites.devotions.some((d) => d.devotionId === 'HEROIC_AWAKENING')
      ).toBe(true);
    }

    // Every Major God has a linked mythic unit costing faith
    for (const major of ALL_MAJOR_GODS) {
      const units = getUnitsByMajorGod(major.id);
      expect(units.length).toBeGreaterThanOrEqual(1);
      for (const u of units) {
        expect(u.family).toBe('mythic');
        expect(u.building).toBe('TEMPLE');
        expect(u.cost.faith).toBeGreaterThan(0);
      }
    }

    // Every Minor God mythicUnitId resolves cleanly in UNIT_REGISTRY
    for (const minor of ALL_MINOR_GODS) {
      const unit = UNIT_REGISTRY[minor.mythicUnitId as keyof typeof UNIT_REGISTRY];
      expect(unit).toBeDefined();
      expect(unit.family).toBe('mythic');
      expect(unit.building).toBe('TEMPLE');
      expect(unit.cost.faith).toBeGreaterThan(0);
      expect(unit.minEra).toBe(minor.era);
      expect(getUnitByMinorGod(minor.id)?.id).toBe(minor.mythicUnitId);
    }

    // Every naval unit is Era II+ and built in SHIPYARD
    for (const ship of getUnitsByFamily('naval')) {
      expect(ship.minEra).toBeGreaterThanOrEqual(2);
      expect(ship.building).toBe('SHIPYARD');
      expect(ship.isNaval).toBe(true);
    }
    expect(UNIT_REGISTRY.TRANSPORT_GALLEY.transportSlots).toBeGreaterThan(0);

    // Every prerequisite references a real tech or devotion
    for (const unit of ALL_UNITS) {
      for (const req of unit.prerequisites.techs) {
        expect(TECH_REGISTRY[req.techId]).toBeDefined();
      }
      for (const req of unit.prerequisites.devotions) {
        expect(DEVOTION_REGISTRY[req.devotionId]).toBeDefined();
      }
    }
  });

  it('defines all 4 fixed defenses with rebuildRatio between 0.5 and 0.7', () => {
    expect(ALL_DEFENSES.map((d) => d.id)).toEqual([
      'WATCHTOWER',
      'BALLISTA',
      'COASTAL_BATTERY',
      'GREEK_FIRE_SIPHON',
    ]);
    for (const def of ALL_DEFENSES) {
      expect(def.building).toBe('WALL');
      expect(def.minEra).toBeGreaterThanOrEqual(2);
      expect(def.rebuildRatio).toBeGreaterThanOrEqual(0.5);
      expect(def.rebuildRatio).toBeLessThanOrEqual(0.7);
    }
    expect(DEFENSE_REGISTRY.COASTAL_BATTERY.isCoastal).toBe(true);
    expect(DEFENSE_REGISTRY.GREEK_FIRE_SIPHON.isCoastal).toBe(true);
    expect(DEFENSE_REGISTRY.WATCHTOWER.isCoastal).toBe(false);
    expect(DEFENSE_REGISTRY.BALLISTA.isCoastal).toBe(false);
  });

  it('defines all 5 tactical doctrines with full matchup matrix', () => {
    expect(ALL_DOCTRINES.map((d) => d.id)).toEqual([
      'PHALANX',
      'FLANK_CHARGE',
      'ARROW_VOLLEY',
      'MYTHIC_ASSAULT',
      'SWIFT_RAID',
    ]);
    for (const doc of ALL_DOCTRINES) {
      for (const other of ALL_DOCTRINES) {
        expect(getDoctrineMatchupMultiplier(doc.id, other.id)).toBeGreaterThan(0);
      }
    }
    expect(DOCTRINE_REGISTRY.PHALANX.matchups.FLANK_CHARGE).toBeGreaterThan(1);
    expect(DOCTRINE_REGISTRY.FLANK_CHARGE.matchups.ARROW_VOLLEY).toBeGreaterThan(1);
    expect(DOCTRINE_REGISTRY.ARROW_VOLLEY.matchups.PHALANX).toBeGreaterThan(1);
    expect(DOCTRINE_REGISTRY.SWIFT_RAID.lootMultiplier).toBeGreaterThan(1.1);
  });

  it('rejects unknown military entity IDs via Zod', () => {
    expect(UnitIdSchema.safeParse('STAR_DESTROYER').success).toBe(false);
    expect(DefenseIdSchema.safeParse('PLASMA_TURRET').success).toBe(false);
    expect(DoctrineIdSchema.safeParse('BLITZKRIEG').success).toBe(false);
  });

  it('validates prerequisites, costs, durations, and fleet capacity accurately', () => {
    expect(
      validateUnitPrerequisites({
        unitId: 'CHAMPION',
        polisEra: 2,
        buildingLevels: { BARRACKS: 5, AGORA: 4 },
        techLevels: {},
        devotionLevels: {},
        majorGod: 'ZEUS',
        minorGods: [],
      }).ok
    ).toBe(false);

    expect(
      validateUnitPrerequisites({
        unitId: 'CHAMPION',
        polisEra: 3,
        buildingLevels: { BARRACKS: 5, AGORA: 4 },
        techLevels: {},
        devotionLevels: { HEROIC_AWAKENING: 1 },
        majorGod: 'ZEUS',
        minorGods: [],
      }).ok
    ).toBe(true);

    expect(
      validateUnitPrerequisites({
        unitId: 'MINOTAUR',
        polisEra: 2,
        buildingLevels: { TEMPLE: 2 },
        techLevels: {},
        devotionLevels: {},
        majorGod: 'ZEUS',
        minorGods: ['HERMES'],
      }).ok
    ).toBe(false);

    expect(
      validateUnitPrerequisites({
        unitId: 'MINOTAUR',
        polisEra: 2,
        buildingLevels: { TEMPLE: 2 },
        techLevels: {},
        devotionLevels: {},
        majorGod: 'ZEUS',
        minorGods: ['ATHENA'],
      }).ok
    ).toBe(true);

    expect(
      validateDefensePrerequisites({
        defenseId: 'COASTAL_BATTERY',
        polisEra: 2,
        buildingLevels: { WALL: 3, SHIPYARD: 1 },
        techLevels: {},
        devotionLevels: {},
        majorGod: 'POSEIDON',
        minorGods: [],
      }).ok
    ).toBe(true);

    const cost = getRecruitmentCost('unit', 'HOPLITE', 3);
    expect(cost.wood).toBe(UNIT_REGISTRY.HOPLITE.cost.wood * 3);
    expect(
      canAffordMilitaryCost(
        { wood: 200, stone: 200, grain: 200, gold: 200, faith: 0, relics: 0 },
        cost
      ).ok
    ).toBe(true);

    const slowDur = getUnitDurationSeconds({
      kind: 'unit',
      entityId: 'HOPLITE',
      buildingLevels: { BARRACKS: 1 },
      buildSpeed: 1,
    });
    const fastDur = getUnitDurationSeconds({
      kind: 'unit',
      entityId: 'HOPLITE',
      buildingLevels: { BARRACKS: 6 },
      buildSpeed: 5,
    });
    expect(fastDur).toBeLessThan(slowDur);

    const cap = computeFleetCapacity({ HOPLITE: 12, TRANSPORT_GALLEY: 1 });
    expect(cap.hasSufficientTransports).toBe(false);
    const capOk = computeFleetCapacity({ HOPLITE: 10, TRANSPORT_GALLEY: 1 });
    expect(capOk.hasSufficientTransports).toBe(true);
    expect(capOk.totalCargoCapacity).toBeGreaterThan(0);
  });
});
