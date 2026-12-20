import { describe, expect, it } from 'vitest';
import { STARTER_BUILDING_LEVELS } from '../constants';
import { computePolisEconomy, getUpgradeDurationSeconds } from '../engine';
import {
  canCastDivinePower,
  canStartDevotionResearch,
  canStartTechResearch,
  evaluateEraAscension,
  getAllValidPantheonBuilds,
  getDevotionCancelRefund,
  getDevotionDurationSeconds,
  getDevotionFaithCost,
  getTechCancelRefund,
  getTechCost,
  getTechDurationSeconds,
  isDivinePowerActive,
  isDivinePowerOnCooldown,
  validateMinorGodSelection,
} from '../progression';
import { ALL_MAJOR_GODS, ALL_MINOR_GODS, type MinorGodId } from '../registries';

describe('minor god 2-to-2 pairing & pantheon builds', () => {
  it('validates all 48 valid builds (6 major gods × 2 × 2 × 2)', () => {
    const allBuilds = getAllValidPantheonBuilds();
    expect(allBuilds).toHaveLength(48);

    for (const major of ALL_MAJOR_GODS) {
      const majorBuilds = getAllValidPantheonBuilds(major.id);
      expect(majorBuilds).toHaveLength(8);
    }

    for (const build of allBuilds) {
      const r2 = validateMinorGodSelection({
        majorGod: build.majorGod,
        targetEra: 2,
        existingMinorGods: {},
        requestedMinorGodId: build.minorGods[2],
      });
      expect(r2.ok).toBe(true);

      const r3 = validateMinorGodSelection({
        majorGod: build.majorGod,
        targetEra: 3,
        existingMinorGods: { 2: build.minorGods[2] },
        requestedMinorGodId: build.minorGods[3],
      });
      expect(r3.ok).toBe(true);

      const r4 = validateMinorGodSelection({
        majorGod: build.majorGod,
        targetEra: 4,
        existingMinorGods: {
          2: build.minorGods[2],
          3: build.minorGods[3],
        },
        requestedMinorGodId: build.minorGods[4],
      });
      expect(r4.ok).toBe(true);
    }
  });

  it('rejects invalid pairings, wrong-era minor gods, missing choices, and mutations', () => {
    // Missing choice on first account unlock
    const missing = validateMinorGodSelection({
      majorGod: 'ZEUS',
      targetEra: 2,
      existingMinorGods: {},
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.errorCode).toBe('MINOR_GOD_CHOICE_REQUIRED');
    }

    // Wrong pairing for ZEUS at Era 2 (ARES is not in [ATHENA, HERMES])
    const wrongPairing = validateMinorGodSelection({
      majorGod: 'ZEUS',
      targetEra: 2,
      existingMinorGods: {},
      requestedMinorGodId: 'ARES',
    });
    expect(wrongPairing.ok).toBe(false);
    if (!wrongPairing.ok) {
      expect(wrongPairing.errorCode).toBe('INVALID_MINOR_GOD_CHOICE');
    }

    // Wrong era (APOLLO is Era 3, not Era 2)
    const wrongEra = validateMinorGodSelection({
      majorGod: 'ZEUS',
      targetEra: 2,
      existingMinorGods: {},
      requestedMinorGodId: 'APOLLO',
    });
    expect(wrongEra.ok).toBe(false);
    if (!wrongEra.ok) {
      expect(wrongEra.errorCode).toBe('INVALID_MINOR_GOD_CHOICE');
    }

    // Reject every invalid (major, era, minor) combination across the entire matrix
    let invalidCount = 0;
    for (const major of ALL_MAJOR_GODS) {
      for (const era of [2, 3, 4] as const) {
        const allowed = new Set<MinorGodId>(major.minorGodChoices[era]);
        for (const minor of ALL_MINOR_GODS) {
          if (allowed.has(minor.id)) continue;
          invalidCount++;
          const check = validateMinorGodSelection({
            majorGod: major.id,
            targetEra: era,
            existingMinorGods: {},
            requestedMinorGodId: minor.id,
          });
          expect(check.ok).toBe(false);
        }
      }
    }
    expect(invalidCount).toBe(6 * 3 * 10);

    // Immutability: already chosen cannot be switched
    const mutateAttempt = validateMinorGodSelection({
      majorGod: 'ZEUS',
      targetEra: 2,
      existingMinorGods: { 2: 'ATHENA' },
      requestedMinorGodId: 'HERMES',
    });
    expect(mutateAttempt.ok).toBe(false);
    if (!mutateAttempt.ok) {
      expect(mutateAttempt.errorCode).toBe('MINOR_GOD_ALREADY_CHOSEN');
    }

    // Second polis ascending without passing minorGodId succeeds using existing choice
    const inheritOk = validateMinorGodSelection({
      majorGod: 'ZEUS',
      targetEra: 2,
      existingMinorGods: { 2: 'ATHENA' },
    });
    expect(inheritOk.ok).toBe(true);
    if (inheritOk.ok) {
      expect(inheritOk.needsChoice).toBe(false);
      expect(inheritOk.chosenMinorGodId).toBe('ATHENA');
    }
  });
});

describe('era ascension rules', () => {
  it('validates building requirements, costs, minor god choice, and Era IV cap', () => {
    const tooLow = evaluateEraAscension({
      currentEra: 1,
      levels: { AGORA: 1, ACADEMY: 0, TEMPLE: 0 },
      resources: { wood: 1000, stone: 1000, grain: 1000, gold: 1000 },
      majorGod: 'ZEUS',
      existingMinorGods: {},
      buildSpeed: 1,
      requestedMinorGodId: 'ATHENA',
      validateChoice: true,
    });
    expect(tooLow.canAscend).toBe(false);
    expect(tooLow.errorCode).toBe('BUILDING_REQUIREMENT_NOT_MET');

    const poor = evaluateEraAscension({
      currentEra: 1,
      levels: { AGORA: 2, ACADEMY: 0, TEMPLE: 0 },
      resources: { wood: 100, stone: 100, grain: 100, gold: 0 },
      majorGod: 'ZEUS',
      existingMinorGods: {},
      buildSpeed: 1,
      requestedMinorGodId: 'ATHENA',
      validateChoice: true,
    });
    expect(poor.canAscend).toBe(false);
    expect(poor.errorCode).toBe('INSUFFICIENT_RESOURCES');

    const validEra2 = evaluateEraAscension({
      currentEra: 1,
      levels: { AGORA: 2, ACADEMY: 0, TEMPLE: 0 },
      resources: { wood: 400, stone: 350, grain: 300, gold: 150 },
      majorGod: 'ZEUS',
      existingMinorGods: {},
      buildSpeed: 1,
      requestedMinorGodId: 'ATHENA',
      validateChoice: true,
    });
    expect(validEra2.canAscend).toBe(true);
    expect(validEra2.nextEra).toBe(2);
    expect(validEra2.needsMinorGodChoice).toBe(true);
    expect(validEra2.chosenMinorGodId).toBe('ATHENA');

    const era3MissingTemple = evaluateEraAscension({
      currentEra: 2,
      levels: { AGORA: 5, ACADEMY: 3, TEMPLE: 2 },
      resources: { wood: 5000, stone: 5000, grain: 5000, gold: 5000 },
      majorGod: 'ZEUS',
      existingMinorGods: { 2: 'ATHENA' },
      buildSpeed: 1,
      requestedMinorGodId: 'APOLLO',
      validateChoice: true,
    });
    expect(era3MissingTemple.canAscend).toBe(false);
    expect(era3MissingTemple.missingRequirements).toContain('TEMPLE:3');

    const maxEra = evaluateEraAscension({
      currentEra: 4,
      levels: { AGORA: 20, ACADEMY: 20, TEMPLE: 20 },
      resources: { wood: 99999, stone: 99999, grain: 99999, gold: 99999 },
      majorGod: 'ZEUS',
      existingMinorGods: { 2: 'ATHENA', 3: 'APOLLO', 4: 'NIKE' },
      buildSpeed: 1,
      validateChoice: true,
    });
    expect(maxEra.canAscend).toBe(false);
    expect(maxEra.errorCode).toBe('MAX_ERA_REACHED');
  });
});

describe('science & devotion pure rules', () => {
  it('computes tech costs, durations, refunds, and prerequisites without ambrosia', () => {
    const c1 = getTechCost('ARCHITECTURE', 1);
    const c2 = getTechCost('ARCHITECTURE', 2);
    expect(c2.wood).toBeGreaterThan(c1.wood);
    expect(getTechCancelRefund('ARCHITECTURE', 1).wood).toBe(
      Math.floor(c1.wood * 0.8)
    );

    const slowDur = getTechDurationSeconds('ARCHITECTURE', 1, 1, 1);
    const fastDur = getTechDurationSeconds('ARCHITECTURE', 1, 5, 2);
    expect(fastDur).toBeLessThan(slowDur);

    const needPrereq = canStartTechResearch({
      techId: 'PHALANX_TACTICS',
      currentTechLevels: { BRONZE_METALLURGY: 1 },
      polisEra: 2,
      academyLevel: 2,
      resources: { wood: 5000, stone: 5000, grain: 5000, gold: 5000 },
      activeScienceQueueCount: 0,
    });
    expect(needPrereq.ok).toBe(false);
    if (!needPrereq.ok) expect(needPrereq.errorCode).toBe('PREREQUISITE_NOT_MET');

    const queueFull = canStartTechResearch({
      techId: 'ARCHITECTURE',
      currentTechLevels: {},
      polisEra: 1,
      academyLevel: 1,
      resources: { wood: 5000, stone: 5000, grain: 5000, gold: 5000 },
      activeScienceQueueCount: 1,
    });
    expect(queueFull.ok).toBe(false);
    if (!queueFull.ok) expect(queueFull.errorCode).toBe('QUEUE_FULL');

    const valid = canStartTechResearch({
      techId: 'PHALANX_TACTICS',
      currentTechLevels: { BRONZE_METALLURGY: 2 },
      polisEra: 2,
      academyLevel: 2,
      resources: { wood: 5000, stone: 5000, grain: 5000, gold: 5000 },
      activeScienceQueueCount: 0,
    });
    expect(valid.ok).toBe(true);
  });

  it('computes devotion faith-only costs, durations, refunds, and prerequisites', () => {
    const f1 = getDevotionFaithCost('TEMPLE_MYSTERIES', 1);
    const f2 = getDevotionFaithCost('TEMPLE_MYSTERIES', 2);
    expect(f2).toBeGreaterThan(f1);
    expect(getDevotionCancelRefund('TEMPLE_MYSTERIES', 1)).toBe(
      Math.floor(f1 * 0.8)
    );
    expect(getDevotionDurationSeconds('TEMPLE_MYSTERIES', 1, 6, 2)).toBeLessThan(
      getDevotionDurationSeconds('TEMPLE_MYSTERIES', 1, 2, 1)
    );

    const noFaith = canStartDevotionResearch({
      devotionId: 'TEMPLE_MYSTERIES',
      currentDevotionLevels: {},
      polisEra: 2,
      templeLevel: 2,
      currentFaith: 10,
      activeDevotionQueueCount: 0,
    });
    expect(noFaith.ok).toBe(false);
    if (!noFaith.ok) expect(noFaith.errorCode).toBe('INSUFFICIENT_FAITH');

    const missingCrossPrereq = canStartDevotionResearch({
      devotionId: 'REALM_CROSSING_RITE',
      currentDevotionLevels: { TEMPLE_MYSTERIES: 3, HEROIC_AWAKENING: 1 },
      polisEra: 3,
      templeLevel: 6,
      currentFaith: 500,
      activeDevotionQueueCount: 0,
    });
    expect(missingCrossPrereq.ok).toBe(false);
    if (!missingCrossPrereq.ok) {
      expect(missingCrossPrereq.errorCode).toBe('PREREQUISITE_NOT_MET');
    }

    const crossOk = canStartDevotionResearch({
      devotionId: 'REALM_CROSSING_RITE',
      currentDevotionLevels: {
        TEMPLE_MYSTERIES: 3,
        HEROIC_AWAKENING: 1,
        SHRINE_ATTUNEMENT: 1,
      },
      polisEra: 3,
      templeLevel: 6,
      currentFaith: 500,
      activeDevotionQueueCount: 0,
    });
    expect(crossOk.ok).toBe(true);
  });
});

describe('modifier pipeline & economy integration', () => {
  it('applies era, minor_god, tech, devotion, and divine_power modifiers in canonical order', () => {
    const levels = {
      ...STARTER_BUILDING_LEVELS,
      TEMPLE: 3,
      ACADEMY: 3,
      HOUSING: 3,
      GRAIN_FARM: 3,
    };

    const baseline = computePolisEconomy(levels, 'DEMETER', { resourceSpeed: 2 }, 100, {
      realm: 'ELYSIAN_FIELDS',
      era: 1,
    });

    const progressed = computePolisEconomy(levels, 'DEMETER', { resourceSpeed: 2 }, 100, {
      realm: 'ELYSIAN_FIELDS',
      era: 3,
      minorGods: ['PERSEPHONE'],
      techLevels: { AGRONOMY: 3, ARCHITECTURE: 4 },
      devotionLevels: { TEMPLE_MYSTERIES: 2 },
      activeDivinePowers: ['SPRING_HARVEST', 'CIVIC_CONCORD'],
    });

    expect(progressed.ratesPerHour.grain).toBeGreaterThan(baseline.ratesPerHour.grain);
    expect(progressed.ratesPerHour.faith).toBeGreaterThan(baseline.ratesPerHour.faith);
    expect(progressed.storageCapacity.wood).toBeGreaterThan(
      baseline.storageCapacity.wood
    );
    expect(progressed.constraints.workers.max).toBeGreaterThan(
      baseline.constraints.workers.max
    );

    const grainSources = progressed.breakdowns.ratesPerHour.grain.breakdown.map(
      (b) => b.source
    );
    expect(grainSources).toEqual([
      'major_god',
      'minor_god',
      'realm',
      'era',
      'tech',
      'divine_power',
      'server_config',
    ]);

    const baseBuildTime = getUpgradeDurationSeconds(
      'LUMBER_MILL',
      3,
      'DEMETER',
      1,
      2,
      { realm: 'ELYSIAN_FIELDS', era: 1 }
    );
    const boostedBuildTime = getUpgradeDurationSeconds(
      'LUMBER_MILL',
      3,
      'DEMETER',
      1,
      2,
      {
        realm: 'ELYSIAN_FIELDS',
        era: 3,
        techLevels: { ARCHITECTURE: 4 },
        activeDivinePowers: ['CIVIC_CONCORD'],
      }
    );
    expect(boostedBuildTime).toBeLessThan(baseBuildTime);
  });
});

describe('divine powers validation', () => {
  it('enforces ownership, polis_buff effectMode, cooldown, active state, and faith', () => {
    const nowMs = Date.UTC(2026, 0, 1, 12, 0, 0);

    const notOwned = canCastDivinePower({
      powerId: 'SPRING_HARVEST',
      ownedMinorGods: ['ATHENA'],
      currentFaith: 200,
      nowMs,
      alreadyActiveOnPolis: false,
    });
    expect(notOwned.ok).toBe(false);
    if (!notOwned.ok) expect(notOwned.errorCode).toBe('MINOR_GOD_NOT_OWNED');

    const combatContract = canCastDivinePower({
      powerId: 'MARTIAL_FURY',
      ownedMinorGods: ['ARES'],
      currentFaith: 200,
      nowMs,
      alreadyActiveOnPolis: false,
    });
    expect(combatContract.ok).toBe(false);
    if (!combatContract.ok) {
      expect(combatContract.errorCode).toBe('TARGET_SYSTEM_NOT_AVAILABLE');
    }

    const onCooldown = canCastDivinePower({
      powerId: 'SPRING_HARVEST',
      ownedMinorGods: ['PERSEPHONE'],
      currentFaith: 200,
      cooldownReadyAtMs: nowMs + 60_000,
      nowMs,
      alreadyActiveOnPolis: false,
    });
    expect(onCooldown.ok).toBe(false);
    if (!onCooldown.ok) expect(onCooldown.errorCode).toBe('ON_COOLDOWN');

    const alreadyActive = canCastDivinePower({
      powerId: 'SPRING_HARVEST',
      ownedMinorGods: ['PERSEPHONE'],
      currentFaith: 200,
      nowMs,
      alreadyActiveOnPolis: true,
    });
    expect(alreadyActive.ok).toBe(false);
    if (!alreadyActive.ok) expect(alreadyActive.errorCode).toBe('ALREADY_ACTIVE');

    const noFaith = canCastDivinePower({
      powerId: 'SPRING_HARVEST',
      ownedMinorGods: ['PERSEPHONE'],
      currentFaith: 10,
      nowMs,
      alreadyActiveOnPolis: false,
    });
    expect(noFaith.ok).toBe(false);
    if (!noFaith.ok) expect(noFaith.errorCode).toBe('INSUFFICIENT_FAITH');

    const ok = canCastDivinePower({
      powerId: 'SPRING_HARVEST',
      ownedMinorGods: ['PERSEPHONE'],
      currentFaith: 200,
      nowMs,
      alreadyActiveOnPolis: false,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(isDivinePowerActive(ok.expiresAtMs, nowMs + 1000)).toBe(true);
      expect(isDivinePowerActive(ok.expiresAtMs, ok.expiresAtMs)).toBe(false);
      expect(isDivinePowerOnCooldown(ok.readyAtMs, nowMs + 1000)).toBe(true);
      expect(isDivinePowerOnCooldown(ok.readyAtMs, ok.readyAtMs)).toBe(false);
    }
  });
});
