import { describe, expect, it } from 'vitest';
import {
  buildShareableReport,
  generatePveGarrison,
  MAX_COMBAT_ROUNDS,
  resolveCombat,
  resolvePveBonusRewards,
  resolveRuinsExploration,
  simulateCombat,
  TERRAIN_MODIFIERS,
} from '../combat';
import { DEFENSE_REGISTRY } from '../registries';

describe('deterministic combat simulator & PvE resolver', () => {
  it('produces identical outcomes for identical seeds and marks simulateCombat approximate', () => {
    const input = {
      seed: 'battle-repeat-42',
      terrain: 'PLAINS' as const,
      isNaval: false,
      attacker: {
        units: { HOPLITE: 12, ARCHER: 6 },
        doctrine: 'PHALANX' as const,
      },
      defender: {
        units: { MILITIA: 10, HIPPEIS: 3 },
        doctrine: 'FLANK_CHARGE' as const,
      },
    };

    const r1 = resolveCombat(input);
    const r2 = resolveCombat(input);
    expect(r1).toEqual(r2);

    const sim = simulateCombat(input);
    expect(sim.isApproximate).toBe(true);
    expect(sim.approximateWarning).toBeTruthy();

    const report = buildShareableReport(r1, { reportId: 'rep-1' });
    expect(report.shareToken.length).toBeGreaterThanOrEqual(8);
    expect(report.embedTag).toBe('[[report:rep-1]]');
  });

  it('sinks attacker transports and skips land battle when naval escort loses', () => {
    const res = resolveCombat({
      seed: 'naval-disaster-1',
      terrain: 'BEACH',
      isNaval: true,
      attacker: {
        units: { BIREME: 1, TRANSPORT_GALLEY: 3, HOPLITE: 25 },
        doctrine: 'PHALANX',
      },
      defender: {
        units: { TRIREME: 8, MILITIA: 1 },
        defenses: { COASTAL_BATTERY: 4 },
        doctrine: 'PHALANX',
      },
    });

    expect(res.navalPhase.executed).toBe(true);
    expect(res.navalPhase.transportsSunk).toBe(true);
    expect(res.navalPhase.landBattleSkipped).toBe(true);
    expect(res.landPhase.executed).toBe(false);
    expect(res.winner).toBe('defender');
    expect(res.attackerFinalUnits.HOPLITE ?? 0).toBe(0);
    expect(res.attackerFinalUnits.TRANSPORT_GALLEY ?? 0).toBe(0);
  });

  it('caps land battle at 6 rounds and applies all 7 biome terrain modifiers', () => {
    const terrains = [
      'PLAINS',
      'FOREST',
      'MOUNTAIN',
      'BEACH',
      'SACRED_GROVE',
      'COASTAL_SEA',
      'DEEP_SEA',
    ] as const;

    for (const t of terrains) {
      expect(TERRAIN_MODIFIERS[t]).toBeDefined();
    }

    const battle = resolveCombat({
      seed: 'six-round-cap',
      terrain: 'MOUNTAIN',
      isNaval: false,
      attacker: {
        units: { BRONZE_COLOSSUS: 20 },
        doctrine: 'MYTHIC_ASSAULT',
      },
      defender: {
        units: { BRONZE_COLOSSUS: 20 },
        doctrine: 'PHALANX',
      },
    });
    expect(battle.landPhase.rounds.length).toBeLessThanOrEqual(MAX_COMBAT_ROUNDS);

    // Mountain gives infantry strong defense bonus (Thermopylae effect)
    const onPlains = resolveCombat({
      seed: 'terrain-compare',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: { units: { HIPPEIS: 10 }, doctrine: 'FLANK_CHARGE' },
      defender: { units: { HOPLITE: 12 }, doctrine: 'PHALANX' },
    });
    const onMountain = resolveCombat({
      seed: 'terrain-compare',
      terrain: 'MOUNTAIN',
      isNaval: false,
      attacker: { units: { HIPPEIS: 10 }, doctrine: 'FLANK_CHARGE' },
      defender: { units: { HOPLITE: 12 }, doctrine: 'PHALANX' },
    });
    expect(onMountain.landPhase.rounds[0].defenderAttack).toBeGreaterThan(
      onPlains.landPhase.rounds[0].defenderAttack
    );
  });

  it('applies AoM triangle, human sub-triangle, doctrine matchups, and siege vs wall', () => {
    // Hero outperforms standard humans vs mythic units
    const humansVsMythic = resolveCombat({
      seed: 'triangle-1',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: { units: { HOPLITE: 8 }, doctrine: 'PHALANX' },
      defender: { units: { HYDRA: 3 }, doctrine: 'PHALANX' },
    });
    const heroesVsMythic = resolveCombat({
      seed: 'triangle-1',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: { units: { CHAMPION: 8 }, doctrine: 'PHALANX' },
      defender: { units: { HYDRA: 3 }, doctrine: 'PHALANX' },
    });
    expect(heroesVsMythic.landPhase.rounds[0].attackerAttack).toBeGreaterThan(
      humansVsMythic.landPhase.rounds[0].attackerAttack * 2
    );

    // Infantry beats cavalry matchup bonus in human sub-triangle
    const infVsCav = resolveCombat({
      seed: 'sub-tri',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: { units: { HOPLITE: 10 }, doctrine: 'PHALANX' },
      defender: { units: { HIPPEIS: 10 }, doctrine: 'PHALANX' },
    });
    const infVsInf = resolveCombat({
      seed: 'sub-tri',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: { units: { HOPLITE: 10 }, doctrine: 'PHALANX' },
      defender: { units: { HOPLITE: 10 }, doctrine: 'PHALANX' },
    });
    expect(infVsCav.landPhase.rounds[0].attackerAttack).toBeGreaterThan(
      infVsInf.landPhase.rounds[0].attackerAttack
    );

    // Doctrine counter: ARROW_VOLLEY beats PHALANX while PHALANX beats FLANK_CHARGE
    const volleyVsPhalanx = resolveCombat({
      seed: 'doc-1',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: { units: { ARCHER: 10 }, doctrine: 'ARROW_VOLLEY' },
      defender: { units: { HOPLITE: 10 }, doctrine: 'PHALANX' },
    });
    const flankVsPhalanx = resolveCombat({
      seed: 'doc-1',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: { units: { ARCHER: 10 }, doctrine: 'FLANK_CHARGE' },
      defender: { units: { HOPLITE: 10 }, doctrine: 'PHALANX' },
    });
    expect(volleyVsPhalanx.landPhase.rounds[0].attackerAttack).toBeGreaterThan(
      flankVsPhalanx.landPhase.rounds[0].attackerAttack
    );

    // Siege degrades wall bonus & hits fortifications hard
    const siegeAttack = resolveCombat({
      seed: 'siege-wall',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: { units: { CATAPULT: 6, HOPLITE: 10 }, doctrine: 'PHALANX' },
      defender: {
        units: { MILITIA: 6 },
        defenses: { WATCHTOWER: 10, BALLISTA: 8 },
        wallLevel: 8,
        doctrine: 'PHALANX',
      },
    });
    expect(siegeAttack.landPhase.finalWallBonus).toBeLessThan(1 + 8 * 0.08);
    // Rebuilt defenses obey 0.5-0.7 rebuildRatio
    const lostTowers = siegeAttack.landPhase.defenderDefenseLosses.WATCHTOWER ?? 0;
    if (lostTowers > 0) {
      const expectedRebuilt = Math.floor(
        lostTowers * DEFENSE_REGISTRY.WATCHTOWER.rebuildRatio
      );
      expect(siegeAttack.rebuiltDefenses.WATCHTOWER ?? 0).toBe(expectedRebuilt);
    }
  });

  it('respects WAREHOUSE protected ratio and surviving cargo capacity on loot', () => {
    const res = resolveCombat({
      seed: 'loot-test',
      terrain: 'PLAINS',
      isNaval: false,
      attacker: {
        units: { HIPPEIS: 20 },
        doctrine: 'SWIFT_RAID',
      },
      defender: {
        units: { MILITIA: 1 },
        doctrine: 'PHALANX',
        resources: { wood: 1000, stone: 1000, grain: 1000, gold: 1000 },
        storageCapacity: 2000,
        protectedStorageRatio: 0.2, // 400 protected per resource -> max 600 raidable each
      },
    });

    expect(res.winner).toBe('attacker');
    expect(res.loot.wood).toBeLessThanOrEqual(600);
    expect(res.loot.stone).toBeLessThanOrEqual(600);
    expect(res.loot.grain).toBeLessThanOrEqual(600);
    expect(res.loot.gold).toBeLessThanOrEqual(600);
    expect(res.loot.totalLooted).toBeLessThanOrEqual(res.loot.cargoCapacity);
  });

  it('generates deterministic PvE garrisons and grants relics/ambrosia on monster lairs & ruins', () => {
    const lair = {
      id: 'poi-lair-1',
      type: 'MONSTER_LAIR' as const,
      tier: 2,
      power: 280,
      rewardWood: 360,
      rewardStone: 280,
      rewardGrain: 200,
      rewardGold: 440,
      rewardAmbrosia: 12,
    };

    const g1 = generatePveGarrison(lair, 'seed-lair');
    const g2 = generatePveGarrison(lair, 'seed-lair');
    expect(g1).toEqual(g2);

    const bonus = resolvePveBonusRewards({
      poi: lair,
      winner: 'attacker',
      seed: 'seed-lair',
    });
    expect(bonus.relics).toBeGreaterThanOrEqual(1);
    expect(bonus.ambrosia).toBeGreaterThanOrEqual(1);

    const ruins = {
      ...lair,
      id: 'poi-ruins-1',
      type: 'ANCIENT_RUINS' as const,
    };
    const r1 = resolveRuinsExploration({
      poi: ruins,
      units: { HOPLITE: 10 },
      seed: 'seed-ruins',
    });
    const r2 = resolveRuinsExploration({
      poi: ruins,
      units: { HOPLITE: 10 },
      seed: 'seed-ruins',
    });
    expect(r1).toEqual(r2);
    expect(r1.outcome).toBeTruthy();
  });
});
