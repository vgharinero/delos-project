import alea from 'alea';
import type { TerrainType } from './map-generator';
import {
  computeFleetCapacity,
  normalizeArmyComposition,
  type ArmyComposition,
  type DefenseComposition,
} from './military';
import {
  collectModifiersForContext,
  evaluateModifiers,
  type ModifierContext,
} from './modifiers';
import {
  DEFENSE_REGISTRY,
  DOCTRINE_REGISTRY,
  getDoctrineMatchupMultiplier,
  UNIT_REGISTRY,
  type DefenseId,
  type DoctrineId,
  type PoiId,
  type UnitFamily,
  type UnitId,
  type UnitRole,
} from './registries';

export const MAX_COMBAT_ROUNDS = 6;

// AoM Tactical Triangle
export const FAMILY_TRIANGLE: Record<UnitFamily, Partial<Record<UnitFamily, number>>> = {
  human: { hero: 1.2 },
  hero: { mythic: 1.45 },
  mythic: { human: 1.3 },
  naval: {},
};

// Human Sub-Triangle (plus siege vs fortifications handled separately)
export const ROLE_SUB_TRIANGLE: Record<UnitRole, Partial<Record<UnitRole, number>>> = {
  infantry: { cavalry: 1.3 },
  cavalry: { ranged: 1.3 },
  ranged: { infantry: 1.25 },
  siege: {},
  hero: {},
  mythic: {},
  scout: {},
  transport: {},
  warship: {},
  colony: {},
};

export type TerrainCombatModifiers = {
  terrain: TerrainType;
  attackerMultiplier: number;
  defenderMultiplier: number;
  roleAttackMultipliers: Partial<Record<UnitRole, number>>;
  roleDefenseMultipliers: Partial<Record<UnitRole, number>>;
  unitAttackMultipliers: Partial<Record<UnitId, number>>;
  coastalDefenseMultiplier: number;
};

export const TERRAIN_MODIFIERS: Record<TerrainType, TerrainCombatModifiers> = {
  PLAINS: {
    terrain: 'PLAINS',
    attackerMultiplier: 1.0,
    defenderMultiplier: 1.0,
    roleAttackMultipliers: { cavalry: 1.15 },
    roleDefenseMultipliers: {},
    unitAttackMultipliers: {},
    coastalDefenseMultiplier: 1.0,
  },
  FOREST: {
    terrain: 'FOREST',
    attackerMultiplier: 1.0,
    defenderMultiplier: 1.08,
    roleAttackMultipliers: { ranged: 1.1, cavalry: 0.82 },
    roleDefenseMultipliers: { ranged: 1.22 },
    unitAttackMultipliers: {},
    coastalDefenseMultiplier: 1.0,
  },
  MOUNTAIN: {
    terrain: 'MOUNTAIN',
    attackerMultiplier: 0.9,
    defenderMultiplier: 1.15,
    roleAttackMultipliers: { cavalry: 0.82, siege: 0.85 },
    roleDefenseMultipliers: { infantry: 1.35 },
    unitAttackMultipliers: {},
    coastalDefenseMultiplier: 1.0,
  },
  BEACH: {
    terrain: 'BEACH',
    attackerMultiplier: 0.85,
    defenderMultiplier: 1.05,
    roleAttackMultipliers: {},
    roleDefenseMultipliers: {},
    unitAttackMultipliers: {},
    coastalDefenseMultiplier: 1.15,
  },
  SACRED_GROVE: {
    terrain: 'SACRED_GROVE',
    attackerMultiplier: 1.0,
    defenderMultiplier: 1.05,
    roleAttackMultipliers: { mythic: 1.22 },
    roleDefenseMultipliers: { mythic: 1.22 },
    unitAttackMultipliers: {},
    coastalDefenseMultiplier: 1.0,
  },
  COASTAL_SEA: {
    terrain: 'COASTAL_SEA',
    attackerMultiplier: 1.0,
    defenderMultiplier: 1.0,
    roleAttackMultipliers: {},
    roleDefenseMultipliers: {},
    unitAttackMultipliers: { BIREME: 1.2 },
    coastalDefenseMultiplier: 1.2,
  },
  DEEP_SEA: {
    terrain: 'DEEP_SEA',
    attackerMultiplier: 1.0,
    defenderMultiplier: 1.0,
    roleAttackMultipliers: {},
    roleDefenseMultipliers: {},
    unitAttackMultipliers: { TRIREME: 1.25 },
    coastalDefenseMultiplier: 0.9,
  },
};

export type CombatSideInput = {
  units: ArmyComposition;
  defenses?: DefenseComposition;
  doctrine: DoctrineId;
  wallLevel?: number;
  modifierContext?: ModifierContext;
  resources?: {
    wood: number;
    stone: number;
    grain: number;
    gold: number;
  };
  storageCapacity?: number;
  protectedStorageRatio?: number;
};

export type CombatSimulationInput = {
  seed: string;
  terrain: TerrainType;
  isNaval: boolean;
  attacker: CombatSideInput;
  defender: CombatSideInput;
};

export type RoundSummary = {
  round: number;
  attackerAttack: number;
  defenderAttack: number;
  attackerUnitsRemaining: number;
  defenderUnitsRemaining: number;
  attackerLosses: number;
  defenderLosses: number;
  wallEffectiveBonus?: number;
};

export type NavalPhaseReport = {
  executed: boolean;
  rounds: RoundSummary[];
  attackerSurvivors: ArmyComposition;
  defenderSurvivors: ArmyComposition;
  attackerLosses: ArmyComposition;
  defenderLosses: ArmyComposition;
  defenderDefenseLosses: DefenseComposition;
  transportsSunk: boolean;
  landBattleSkipped: boolean;
};

export type LandPhaseReport = {
  executed: boolean;
  rounds: RoundSummary[];
  attackerSurvivors: ArmyComposition;
  defenderSurvivors: ArmyComposition;
  attackerLosses: ArmyComposition;
  defenderLosses: ArmyComposition;
  defenderDefenseLosses: DefenseComposition;
  rebuiltDefenses: DefenseComposition;
  finalWallBonus: number;
};

export type LootBreakdown = {
  wood: number;
  stone: number;
  grain: number;
  gold: number;
  relics: number;
  ambrosia: number;
  cargoCapacity: number;
  totalLooted: number;
};

export type CombatOutcome = 'attacker' | 'defender' | 'draw';

export type CombatResult = {
  seed: string;
  winner: CombatOutcome;
  terrain: TerrainType;
  isNaval: boolean;
  attackerDoctrine: DoctrineId;
  defenderDoctrine: DoctrineId;
  navalPhase: NavalPhaseReport;
  landPhase: LandPhaseReport;
  attackerFinalUnits: ArmyComposition;
  defenderFinalUnits: ArmyComposition;
  attackerTotalLosses: ArmyComposition;
  defenderTotalLosses: ArmyComposition;
  defenderFinalDefenses: DefenseComposition;
  rebuiltDefenses: DefenseComposition;
  loot: LootBreakdown;
  glory: number;
  isApproximate?: boolean;
  approximateWarning?: string;
};

function sumCounts(map: Record<string, number | undefined>): number {
  let total = 0;
  for (const val of Object.values(map)) {
    total += Math.max(0, Math.floor(val ?? 0));
  }
  return total;
}

function addInto<T extends string>(
  target: Partial<Record<T, number>>,
  key: T,
  amount: number
) {
  if (amount <= 0) return;
  target[key] = (target[key] ?? 0) + amount;
}

function cloneComp<T extends string>(src: Partial<Record<T, number>>): Partial<Record<T, number>> {
  const out: Partial<Record<T, number>> = {};
  for (const [k, v] of Object.entries(src)) {
    const qty = Math.max(0, Math.floor((v as number | undefined) ?? 0));
    if (qty > 0) out[k as T] = qty;
  }
  return out;
}

function getModifiedFactor(
  ctx: ModifierContext | undefined,
  target: Parameters<typeof evaluateModifiers>[0]['target'],
  base = 1,
  min = 0.25
): number {
  if (!ctx) return base;
  const entries = collectModifiersForContext(ctx);
  if (entries.length === 0) return base;
  return evaluateModifiers({
    target,
    base,
    modifiers: entries,
    clamp: { min },
  }).final;
}

function getUnitRoleAttackMod(
  ctx: ModifierContext | undefined,
  role: UnitRole,
  family: UnitFamily
): number {
  let mult = getModifiedFactor(ctx, 'expedition_attack', 1);
  if (role === 'infantry') mult *= getModifiedFactor(ctx, 'infantry_attack', 1);
  if (role === 'ranged') mult *= getModifiedFactor(ctx, 'ranged_attack', 1);
  if (role === 'cavalry') mult *= getModifiedFactor(ctx, 'cavalry_attack', 1);
  if (role === 'siege') mult *= getModifiedFactor(ctx, 'siege_attack', 1);
  if (family === 'hero') mult *= getModifiedFactor(ctx, 'hero_power', 1);
  if (family === 'mythic') mult *= getModifiedFactor(ctx, 'mythic_power', 1);
  return mult;
}

function getUnitRoleDefenseMod(
  ctx: ModifierContext | undefined,
  role: UnitRole,
  family: UnitFamily,
  isNavalUnit: boolean
): number {
  let mult = getModifiedFactor(ctx, 'unit_armor', 1);
  if (isNavalUnit) mult *= getModifiedFactor(ctx, 'ship_hull', 1);
  if (role === 'infantry') mult *= getModifiedFactor(ctx, 'infantry_defense', 1);
  if (role === 'cavalry') mult *= getModifiedFactor(ctx, 'cavalry_defense', 1);
  if (family === 'hero') mult *= getModifiedFactor(ctx, 'hero_power', 1);
  if (family === 'mythic') mult *= getModifiedFactor(ctx, 'mythic_power', 1);
  return mult;
}

function splitUnitsByDomain(units: ArmyComposition): {
  land: ArmyComposition;
  navalEscorts: ArmyComposition;
  navalTransports: ArmyComposition;
} {
  const land: ArmyComposition = {};
  const navalEscorts: ArmyComposition = {};
  const navalTransports: ArmyComposition = {};

  for (const [rawId, rawCount] of Object.entries(units)) {
    const qty = Math.max(0, Math.floor(rawCount ?? 0));
    if (qty <= 0) continue;
    const def = UNIT_REGISTRY[rawId as UnitId];
    if (!def) continue;

    if (def.isNaval) {
      if (def.role === 'transport' || def.role === 'colony') {
        navalTransports[def.id] = qty;
      } else {
        navalEscorts[def.id] = qty;
      }
    } else {
      land[def.id] = qty;
    }
  }

  return { land, navalEscorts, navalTransports };
}

function countShareByFamily(units: ArmyComposition): Record<UnitFamily, number> {
  const counts: Record<UnitFamily, number> = {
    human: 0,
    hero: 0,
    mythic: 0,
    naval: 0,
  };
  let total = 0;
  for (const [rawId, qty] of Object.entries(units)) {
    const count = qty ?? 0;
    if (count <= 0) continue;
    const def = UNIT_REGISTRY[rawId as UnitId];
    if (!def) continue;
    counts[def.family] += count;
    total += count;
  }
  if (total <= 0) return counts;
  return {
    human: counts.human / total,
    hero: counts.hero / total,
    mythic: counts.mythic / total,
    naval: counts.naval / total,
  };
}

function countShareByRole(units: ArmyComposition): Partial<Record<UnitRole, number>> {
  const counts: Partial<Record<UnitRole, number>> = {};
  let total = 0;
  for (const [rawId, qty] of Object.entries(units)) {
    const count = qty ?? 0;
    if (count <= 0) continue;
    const def = UNIT_REGISTRY[rawId as UnitId];
    if (!def) continue;
    counts[def.role] = (counts[def.role] ?? 0) + count;
    total += count;
  }
  if (total <= 0) return counts;
  const out: Partial<Record<UnitRole, number>> = {};
  for (const [role, c] of Object.entries(counts)) {
    out[role as UnitRole] = (c ?? 0) / total;
  }
  return out;
}

function computeCounterMultiplier(
  attackerUnitId: UnitId,
  enemyUnits: ArmyComposition,
  enemyHasFortifications: boolean
): number {
  const def = UNIT_REGISTRY[attackerUnitId];
  const enemyFamilies = countShareByFamily(enemyUnits);
  const enemyRoles = countShareByRole(enemyUnits);

  let mult = 1;

  // AoM Triangle (human > hero > mythic > human)
  const familyBonus = FAMILY_TRIANGLE[def.family];
  for (const [targetFam, bonus] of Object.entries(familyBonus)) {
    const share = enemyFamilies[targetFam as UnitFamily] ?? 0;
    if (share > 0 && bonus) {
      mult *= 1 + (bonus - 1) * share;
    }
  }

  // Human sub-triangle (infantry > cavalry > ranged > infantry)
  const roleBonus = ROLE_SUB_TRIANGLE[def.role];
  for (const [targetRole, bonus] of Object.entries(roleBonus)) {
    const share = enemyRoles[targetRole as UnitRole] ?? 0;
    if (share > 0 && bonus) {
      mult *= 1 + (bonus - 1) * share;
    }
  }

  // Siege shines against walls/fixed defenses
  if (def.role === 'siege' && enemyHasFortifications) {
    mult *= 1.5;
  }

  return mult;
}

function applyCasualtiesToUnits(
  units: ArmyComposition,
  incomingDamage: number,
  defenseMultiplierFn: (unitId: UnitId) => number,
  casualtyScale: number
): { remaining: ArmyComposition; losses: ArmyComposition; totalLost: number } {
  const remaining = cloneComp(units);
  const losses: ArmyComposition = {};
  const entries = Object.entries(remaining).filter(([, c]) => (c ?? 0) > 0) as Array<
    [UnitId, number]
  >;
  if (entries.length === 0 || incomingDamage <= 0) {
    return { remaining, losses, totalLost: 0 };
  }

  const totalHpPool = entries.reduce((acc, [id, count]) => {
    const def = UNIT_REGISTRY[id];
    const effectiveHp = (def.hp + def.defense * 0.6) * defenseMultiplierFn(id);
    return acc + effectiveHp * count;
  }, 0);

  if (totalHpPool <= 0) {
    return { remaining, losses, totalLost: 0 };
  }

  const lossRatio = Math.min(1, (incomingDamage * casualtyScale) / totalHpPool);
  let totalLost = 0;

  for (const [id, count] of entries) {
    const rawLoss = count * lossRatio;
    const lost = Math.min(count, rawLoss >= 0.999 ? Math.round(rawLoss) : Math.floor(rawLoss));
    const finalLost =
      lost === 0 && lossRatio >= 0.35 && count === 1 ? 1 : lost;
    if (finalLost > 0) {
      remaining[id] = count - finalLost;
      if (remaining[id] === 0) delete remaining[id];
      addInto(losses, id, finalLost);
      totalLost += finalLost;
    }
  }

  // Ensure meaningful damage always removes at least 1 unit when damage >= 50% of weakest unit HP
  if (totalLost === 0 && entries.length > 0 && lossRatio >= 0.08) {
    entries.sort((a, b) => UNIT_REGISTRY[a[0]].hp - UNIT_REGISTRY[b[0]].hp);
    const [weakId, weakCount] = entries[0];
    const effectiveUnitHp =
      (UNIT_REGISTRY[weakId].hp + UNIT_REGISTRY[weakId].defense * 0.6) *
      defenseMultiplierFn(weakId);
    if (incomingDamage * casualtyScale >= effectiveUnitHp * 0.5) {
      remaining[weakId] = weakCount - 1;
      if (remaining[weakId] === 0) delete remaining[weakId];
      addInto(losses, weakId, 1);
      totalLost += 1;
    }
  }

  return { remaining, losses, totalLost };
}

function applyCasualtiesToDefenses(
  defenses: DefenseComposition,
  incomingDamage: number,
  coastalOnly: boolean,
  fortBonus: number
): { remaining: DefenseComposition; losses: DefenseComposition } {
  const remaining = cloneComp(defenses);
  const losses: DefenseComposition = {};
  const entries = (
    Object.entries(remaining) as Array<[DefenseId, number]>
  ).filter(([id, c]) => {
    if ((c ?? 0) <= 0) return false;
    return coastalOnly ? DEFENSE_REGISTRY[id].isCoastal : true;
  });

  if (entries.length === 0 || incomingDamage <= 0) {
    return { remaining, losses };
  }

  const totalHp = entries.reduce((acc, [id, count]) => {
    const def = DEFENSE_REGISTRY[id];
    return acc + (def.hp + def.defense * 0.5) * fortBonus * count;
  }, 0);

  if (totalHp <= 0) return { remaining, losses };

  const lossRatio = Math.min(1, incomingDamage / totalHp);
  for (const [id, count] of entries) {
    const lost = Math.min(count, Math.floor(count * lossRatio + (lossRatio >= 0.5 ? 0.5 : 0)));
    if (lost > 0) {
      remaining[id] = count - lost;
      if (remaining[id] === 0) delete remaining[id];
      addInto(losses, id, lost);
    }
  }

  return { remaining, losses };
}

export function resolveCombat(input: CombatSimulationInput): CombatResult {
  const { seed, terrain, isNaval, attacker, defender } = input;
  const rng = alea(seed);
  const terrainMod = TERRAIN_MODIFIERS[terrain];
  const seaTerrainMod =
    terrain === 'COASTAL_SEA' || terrain === 'DEEP_SEA'
      ? terrainMod
      : TERRAIN_MODIFIERS.COASTAL_SEA;

  const atkUnitsStart = normalizeArmyComposition(attacker.units);
  const defUnitsStart = normalizeArmyComposition(defender.units);
  let defDefenses: DefenseComposition = cloneComp(defender.defenses ?? {});

  const atkDoc = DOCTRINE_REGISTRY[attacker.doctrine];
  const defDoc = DOCTRINE_REGISTRY[defender.doctrine];
  const atkMatchup = getDoctrineMatchupMultiplier(attacker.doctrine, defender.doctrine);
  const defMatchup = getDoctrineMatchupMultiplier(defender.doctrine, attacker.doctrine);

  const atkParts = splitUnitsByDomain(atkUnitsStart);
  const defParts = splitUnitsByDomain(defUnitsStart);

  const attackerTotalLosses: ArmyComposition = {};
  const defenderTotalLosses: ArmyComposition = {};
  const totalDefenseLosses: DefenseComposition = {};

  // === PHASE 1: Naval Clash ===
  const navalPhase: NavalPhaseReport = {
    executed: false,
    rounds: [],
    attackerSurvivors: {},
    defenderSurvivors: {},
    attackerLosses: {},
    defenderLosses: {},
    defenderDefenseLosses: {},
    transportsSunk: false,
    landBattleSkipped: false,
  };

  let atkLand = cloneComp(atkParts.land);
  let atkEscorts = cloneComp(atkParts.navalEscorts);
  let atkTransports = cloneComp(atkParts.navalTransports);
  let defLand = cloneComp(defParts.land);
  let defEscorts = cloneComp(defParts.navalEscorts);
  let defTransports = cloneComp(defParts.navalTransports);

  const hasDefenderCoastalDefense = Object.entries(defDefenses).some(
    ([id, c]) => (c ?? 0) > 0 && DEFENSE_REGISTRY[id as DefenseId].isCoastal
  );
  const hasDefenderNavalPresence = sumCounts(defEscorts) > 0 || hasDefenderCoastalDefense;

  if (isNaval && (hasDefenderNavalPresence || sumCounts(atkEscorts) > 0)) {
    navalPhase.executed = true;

    // Unescorted transports facing warships or coastal batteries sink immediately
    if (sumCounts(atkEscorts) === 0 && hasDefenderNavalPresence) {
      for (const [id, count] of Object.entries(atkTransports)) {
        addInto(navalPhase.attackerLosses, id as UnitId, count ?? 0);
        addInto(attackerTotalLosses, id as UnitId, count ?? 0);
      }
      for (const [id, count] of Object.entries(atkLand)) {
        addInto(navalPhase.attackerLosses, id as UnitId, count ?? 0);
        addInto(attackerTotalLosses, id as UnitId, count ?? 0);
      }
      atkTransports = {};
      atkLand = {};
      navalPhase.transportsSunk = true;
      navalPhase.landBattleSkipped = true;
    } else if (hasDefenderNavalPresence) {
      for (let round = 1; round <= MAX_COMBAT_ROUNDS; round++) {
        const atkCount = sumCounts(atkEscorts);
        const defCount = sumCounts(defEscorts);
        const coastalDefCount = Object.entries(defDefenses)
          .filter(([id]) => DEFENSE_REGISTRY[id as DefenseId].isCoastal)
          .reduce((acc, [, c]) => acc + (c ?? 0), 0);

        if (atkCount <= 0 || (defCount <= 0 && coastalDefCount <= 0)) break;

        const atkVariance = 0.95 + rng() * 0.1;
        const defVariance = 0.95 + rng() * 0.1;

        let atkPower = 0;
        for (const [rawId, count] of Object.entries(atkEscorts)) {
          const def = UNIT_REGISTRY[rawId as UnitId];
          const unitTerrain = seaTerrainMod.unitAttackMultipliers[def.id] ?? 1;
          const modAtk = getUnitRoleAttackMod(attacker.modifierContext, def.role, def.family);
          atkPower += def.attack * (count ?? 0) * unitTerrain * modAtk * seaTerrainMod.attackerMultiplier;
        }
        atkPower *= atkVariance;

        let defPower = 0;
        for (const [rawId, count] of Object.entries(defEscorts)) {
          const def = UNIT_REGISTRY[rawId as UnitId];
          const unitTerrain = seaTerrainMod.unitAttackMultipliers[def.id] ?? 1;
          const modAtk = getUnitRoleAttackMod(defender.modifierContext, def.role, def.family);
          defPower += def.attack * (count ?? 0) * unitTerrain * modAtk * seaTerrainMod.defenderMultiplier;
        }
        for (const [rawId, count] of Object.entries(defDefenses)) {
          const def = DEFENSE_REGISTRY[rawId as DefenseId];
          if (!def.isCoastal || (count ?? 0) <= 0) continue;
          defPower +=
            def.attack *
            (count ?? 0) *
            def.antiNavalMultiplier *
            seaTerrainMod.coastalDefenseMultiplier;
        }
        defPower *= defVariance;

        const atkDmgTakenMod = getModifiedFactor(attacker.modifierContext, 'damage_taken', 1);
        const defDmgTakenMod = getModifiedFactor(defender.modifierContext, 'damage_taken', 1);

        const atkRes = applyCasualtiesToUnits(
          atkEscorts,
          defPower * atkDmgTakenMod * 0.55,
          (id) => getUnitRoleDefenseMod(attacker.modifierContext, UNIT_REGISTRY[id].role, UNIT_REGISTRY[id].family, true),
          1.0
        );
        const defRes = applyCasualtiesToUnits(
          defEscorts,
          atkPower * defDmgTakenMod * 0.45,
          (id) => getUnitRoleDefenseMod(defender.modifierContext, UNIT_REGISTRY[id].role, UNIT_REGISTRY[id].family, true),
          1.0
        );
        const coastRes = applyCasualtiesToDefenses(
          defDefenses,
          atkPower * defDmgTakenMod * 0.35,
          true,
          1.0
        );

        atkEscorts = atkRes.remaining;
        defEscorts = defRes.remaining;
        defDefenses = coastRes.remaining;

        for (const [id, lost] of Object.entries(atkRes.losses)) {
          addInto(navalPhase.attackerLosses, id as UnitId, lost ?? 0);
          addInto(attackerTotalLosses, id as UnitId, lost ?? 0);
        }
        for (const [id, lost] of Object.entries(defRes.losses)) {
          addInto(navalPhase.defenderLosses, id as UnitId, lost ?? 0);
          addInto(defenderTotalLosses, id as UnitId, lost ?? 0);
        }
        for (const [id, lost] of Object.entries(coastRes.losses)) {
          addInto(navalPhase.defenderDefenseLosses, id as DefenseId, lost ?? 0);
          addInto(totalDefenseLosses, id as DefenseId, lost ?? 0);
        }

        navalPhase.rounds.push({
          round,
          attackerAttack: Math.round(atkPower),
          defenderAttack: Math.round(defPower),
          attackerUnitsRemaining: sumCounts(atkEscorts),
          defenderUnitsRemaining: sumCounts(defEscorts),
          attackerLosses: atkRes.totalLost,
          defenderLosses: defRes.totalLost,
        });
      }

      // If attacker escorts are wiped out, transports & embarked army sink before landing!
      if (sumCounts(atkEscorts) === 0 && (sumCounts(atkTransports) > 0 || sumCounts(atkLand) > 0)) {
        for (const [id, count] of Object.entries(atkTransports)) {
          addInto(navalPhase.attackerLosses, id as UnitId, count ?? 0);
          addInto(attackerTotalLosses, id as UnitId, count ?? 0);
        }
        for (const [id, count] of Object.entries(atkLand)) {
          addInto(navalPhase.attackerLosses, id as UnitId, count ?? 0);
          addInto(attackerTotalLosses, id as UnitId, count ?? 0);
        }
        atkTransports = {};
        atkLand = {};
        navalPhase.transportsSunk = true;
        navalPhase.landBattleSkipped = true;
      }

      // If defender escorts wiped out and defender had transports, they are captured/sunk
      if (sumCounts(defEscorts) === 0 && sumCounts(atkEscorts) > 0 && sumCounts(defTransports) > 0) {
        for (const [id, count] of Object.entries(defTransports)) {
          addInto(navalPhase.defenderLosses, id as UnitId, count ?? 0);
          addInto(defenderTotalLosses, id as UnitId, count ?? 0);
        }
        defTransports = {};
      }
    }

    navalPhase.attackerSurvivors = { ...atkEscorts, ...atkTransports };
    navalPhase.defenderSurvivors = { ...defEscorts, ...defTransports };
  }

  // === PHASE 2: Land Battle ===
  const landPhase: LandPhaseReport = {
    executed: false,
    rounds: [],
    attackerSurvivors: {},
    defenderSurvivors: {},
    attackerLosses: {},
    defenderLosses: {},
    defenderDefenseLosses: {},
    rebuiltDefenses: {},
    finalWallBonus: 1,
  };

  const landTerrainMod =
    terrain === 'COASTAL_SEA' || terrain === 'DEEP_SEA'
      ? TERRAIN_MODIFIERS.BEACH
      : terrainMod;

  const baseWallLevel = Math.max(0, defender.wallLevel ?? 0);
  const wallModMultiplier = getModifiedFactor(defender.modifierContext, 'wall_defense', 1);
  let effectiveWallBonus = 1 + baseWallLevel * 0.08 * wallModMultiplier;
  // SOLAR_FIRE divine power burns wall/defenses slightly
  const siegeBurn = getModifiedFactor(attacker.modifierContext, 'siege_burn', 0, 0);
  if (siegeBurn > 0) {
    effectiveWallBonus = Math.max(1, effectiveWallBonus * (1 - Math.min(0.4, siegeBurn)));
  }

  const amphibiousPenalty =
    isNaval && terrain !== 'BEACH' ? 0.92 : 1.0;

  if (!navalPhase.landBattleSkipped && sumCounts(atkLand) > 0) {
    landPhase.executed = true;
    const defMoralMod = getModifiedFactor(defender.modifierContext, 'defensive_moral', 1);
    const atkDmgTakenMod = getModifiedFactor(attacker.modifierContext, 'damage_taken', 1);
    const defDmgTakenMod = getModifiedFactor(defender.modifierContext, 'damage_taken', 1);

    for (let round = 1; round <= MAX_COMBAT_ROUNDS; round++) {
      const atkCount = sumCounts(atkLand);
      const defCount = sumCounts(defLand);
      const defFortCount = sumCounts(defDefenses);
      if (atkCount <= 0 || (defCount <= 0 && defFortCount <= 0)) break;

      const hasFortifications = baseWallLevel > 0 || defFortCount > 0;
      const atkVariance = 0.95 + rng() * 0.1;
      const defVariance = 0.95 + rng() * 0.1;

      // Siege chips down wall bonus each round
      let siegePowerTotal = 0;
      let atkPower = 0;
      for (const [rawId, count] of Object.entries(atkLand)) {
        const def = UNIT_REGISTRY[rawId as UnitId];
        const qty = count ?? 0;
        const counter = computeCounterMultiplier(def.id, defLand, hasFortifications);
        const terrRole = landTerrainMod.roleAttackMultipliers[def.role] ?? 1;
        const docRole = atkDoc.roleAttackBonuses[def.role] ?? 1;
        const modAtk = getUnitRoleAttackMod(attacker.modifierContext, def.role, def.family);
        const unitPower =
          def.attack *
          qty *
          counter *
          terrRole *
          docRole *
          modAtk *
          atkDoc.attackMultiplier *
          atkMatchup *
          landTerrainMod.attackerMultiplier *
          amphibiousPenalty;
        atkPower += unitPower;
        if (def.role === 'siege') {
          siegePowerTotal += unitPower;
        }
      }
      atkPower *= atkVariance;

      let defPower = 0;
      for (const [rawId, count] of Object.entries(defLand)) {
        const def = UNIT_REGISTRY[rawId as UnitId];
        const qty = count ?? 0;
        const counter = computeCounterMultiplier(def.id, atkLand, false);
        const terrRole = landTerrainMod.roleDefenseMultipliers[def.role] ?? 1;
        const docRole = defDoc.roleDefenseBonuses[def.role] ?? 1;
        const modAtk = getUnitRoleAttackMod(defender.modifierContext, def.role, def.family);
        defPower +=
          (def.attack * 0.65 + def.defense * 0.55) *
          qty *
          counter *
          terrRole *
          docRole *
          modAtk *
          defDoc.defenseMultiplier *
          defMatchup *
          landTerrainMod.defenderMultiplier *
          defMoralMod;
      }
      for (const [rawId, count] of Object.entries(defDefenses)) {
        const def = DEFENSE_REGISTRY[rawId as DefenseId];
        defPower += def.attack * (count ?? 0) * def.antiLandMultiplier * effectiveWallBonus;
      }
      defPower *= defVariance;

      // Apply casualties
      const atkRes = applyCasualtiesToUnits(
        atkLand,
        defPower * atkDmgTakenMod * 0.55,
        (id) => {
          const u = UNIT_REGISTRY[id];
          return (
            getUnitRoleDefenseMod(attacker.modifierContext, u.role, u.family, false) *
            (atkDoc.roleDefenseBonuses[u.role] ?? 1)
          );
        },
        atkDoc.casualtyMultiplier
      );

      const defUnitDamage = atkPower * defDmgTakenMod * (defFortCount > 0 ? 0.52 : 0.68);
      const defRes = applyCasualtiesToUnits(
        defLand,
        defUnitDamage,
        (id) => {
          const u = UNIT_REGISTRY[id];
          return (
            getUnitRoleDefenseMod(defender.modifierContext, u.role, u.family, false) *
            effectiveWallBonus *
            (landTerrainMod.roleDefenseMultipliers[u.role] ?? 1) *
            (defDoc.roleDefenseBonuses[u.role] ?? 1)
          );
        },
        defDoc.casualtyMultiplier
      );

      const defFortDamage =
        (atkPower * 0.32 + siegePowerTotal * 0.45) * defDmgTakenMod;
      const fortRes = applyCasualtiesToDefenses(
        defDefenses,
        defFortDamage,
        false,
        effectiveWallBonus
      );

      // Siege degrades wall defense bonus over rounds (never below 1.0)
      if (siegePowerTotal > 0 && effectiveWallBonus > 1) {
        effectiveWallBonus = Math.max(1, effectiveWallBonus - Math.min(0.12, siegePowerTotal / 2500));
      }

      atkLand = atkRes.remaining;
      defLand = defRes.remaining;
      defDefenses = fortRes.remaining;

      for (const [id, lost] of Object.entries(atkRes.losses)) {
        addInto(landPhase.attackerLosses, id as UnitId, lost ?? 0);
        addInto(attackerTotalLosses, id as UnitId, lost ?? 0);
      }
      for (const [id, lost] of Object.entries(defRes.losses)) {
        addInto(landPhase.defenderLosses, id as UnitId, lost ?? 0);
        addInto(defenderTotalLosses, id as UnitId, lost ?? 0);
      }
      for (const [id, lost] of Object.entries(fortRes.losses)) {
        addInto(landPhase.defenderDefenseLosses, id as DefenseId, lost ?? 0);
        addInto(totalDefenseLosses, id as DefenseId, lost ?? 0);
      }

      landPhase.rounds.push({
        round,
        attackerAttack: Math.round(atkPower),
        defenderAttack: Math.round(defPower),
        attackerUnitsRemaining: sumCounts(atkLand),
        defenderUnitsRemaining: sumCounts(defLand),
        attackerLosses: atkRes.totalLost,
        defenderLosses: defRes.totalLost,
        wallEffectiveBonus: Math.round(effectiveWallBonus * 100) / 100,
      });
    }
  }

  // OGame-style partial defense rebuild (0.50–0.70 per DefenseDefinition.rebuildRatio)
  const rebuiltDefenses: DefenseComposition = {};
  for (const [rawId, lostCount] of Object.entries(totalDefenseLosses)) {
    const id = rawId as DefenseId;
    const lost = Math.max(0, Math.floor(lostCount ?? 0));
    if (lost <= 0) continue;
    const ratio = DEFENSE_REGISTRY[id].rebuildRatio;
    const rebuilt = Math.floor(lost * ratio);
    if (rebuilt > 0) {
      rebuiltDefenses[id] = rebuilt;
      addInto(defDefenses, id, rebuilt);
    }
  }

  landPhase.attackerSurvivors = cloneComp(atkLand);
  landPhase.defenderSurvivors = cloneComp(defLand);
  landPhase.rebuiltDefenses = rebuiltDefenses;
  landPhase.finalWallBonus = Math.round(effectiveWallBonus * 100) / 100;

  const attackerFinalUnits: ArmyComposition = {
    ...atkLand,
    ...atkEscorts,
    ...atkTransports,
  };
  const defenderFinalUnits: ArmyComposition = {
    ...defLand,
    ...defEscorts,
    ...defTransports,
  };

  const atkRemainingTotal = sumCounts(attackerFinalUnits);
  const defCombatRemaining = sumCounts(defLand) + sumCounts(defEscorts);
  const atkCombatRemaining = sumCounts(atkLand) + sumCounts(atkEscorts);

  let winner: CombatOutcome;
  if (navalPhase.transportsSunk) {
    winner = 'defender';
  } else if (defCombatRemaining === 0 && atkRemainingTotal > 0) {
    winner = 'attacker';
  } else if (atkCombatRemaining === 0 && defCombatRemaining > 0) {
    winner = 'defender';
  } else if (atkCombatRemaining === 0 && defCombatRemaining === 0) {
    winner = 'draw';
  } else {
    winner = 'draw';
  }

  // === PHASE 3: Loot ===
  const cargoMult = getModifiedFactor(attacker.modifierContext, 'cargo_capacity', 1);
  const survivingCap = computeFleetCapacity(attackerFinalUnits, cargoMult);
  const maxLootCargo = Math.floor(survivingCap.totalCargoCapacity * atkDoc.lootMultiplier);

  const loot: LootBreakdown = {
    wood: 0,
    stone: 0,
    grain: 0,
    gold: 0,
    relics: 0,
    ambrosia: 0,
    cargoCapacity: maxLootCargo,
    totalLooted: 0,
  };

  if (winner === 'attacker' && defender.resources && maxLootCargo > 0) {
    const protectedPerResource =
      defender.storageCapacity && defender.protectedStorageRatio
        ? Math.floor(defender.storageCapacity * Math.min(0.5, Math.max(0, defender.protectedStorageRatio)))
        : 0;

    const raidable = {
      wood: Math.max(0, Math.floor(defender.resources.wood) - protectedPerResource),
      stone: Math.max(0, Math.floor(defender.resources.stone) - protectedPerResource),
      grain: Math.max(0, Math.floor(defender.resources.grain) - protectedPerResource),
      gold: Math.max(0, Math.floor(defender.resources.gold) - protectedPerResource),
    };

    const totalRaidable =
      raidable.wood + raidable.stone + raidable.grain + raidable.gold;

    if (totalRaidable > 0) {
      const ratio = Math.min(1, maxLootCargo / totalRaidable);
      loot.wood = Math.floor(raidable.wood * ratio);
      loot.stone = Math.floor(raidable.stone * ratio);
      loot.grain = Math.floor(raidable.grain * ratio);
      loot.gold = Math.floor(raidable.gold * ratio);

      // Distribute remainder deterministically up to cargo cap
      let remainder =
        maxLootCargo - (loot.wood + loot.stone + loot.grain + loot.gold);
      const keys: Array<'gold' | 'wood' | 'stone' | 'grain'> = [
        'gold',
        'wood',
        'stone',
        'grain',
      ];
      for (const k of keys) {
        if (remainder <= 0) break;
        const left = raidable[k] - loot[k];
        if (left > 0) {
          const take = Math.min(left, remainder);
          loot[k] += take;
          remainder -= take;
        }
      }

      loot.totalLooted = loot.wood + loot.stone + loot.grain + loot.gold;
    }
  }

  const glory = Math.max(
    0,
    Math.round(sumCounts(defenderTotalLosses) * 3 + sumCounts(attackerTotalLosses))
  );

  return {
    seed,
    winner,
    terrain,
    isNaval,
    attackerDoctrine: attacker.doctrine,
    defenderDoctrine: defender.doctrine,
    navalPhase,
    landPhase,
    attackerFinalUnits,
    defenderFinalUnits,
    attackerTotalLosses,
    defenderTotalLosses,
    defenderFinalDefenses: defDefenses,
    rebuiltDefenses,
    loot,
    glory,
  };
}

export function simulateCombat(input: CombatSimulationInput): CombatResult {
  const result = resolveCombat(input);
  return {
    ...result,
    isApproximate: true,
    approximateWarning:
      'Simulation is approximate: enemy doctrines, terrain nuances, and unseen divine powers are assumed.',
  };
}

export type PvePoiInput = {
  id: string;
  type: PoiId;
  tier: number;
  power: number;
  rewardWood: number;
  rewardStone: number;
  rewardGrain: number;
  rewardGold: number;
  rewardAmbrosia: number;
};

export function generatePveGarrison(
  poi: PvePoiInput,
  seed: string
): { units: ArmyComposition; doctrine: DoctrineId } {
  const rng = alea(`${seed}:garrison:${poi.id}`);
  const tier = Math.max(1, poi.tier);

  if (poi.type === 'BARBARIAN_CAMP') {
    return {
      units: {
        MILITIA: 2 + tier * 2 + Math.floor(rng() * 2),
        ARCHER: Math.max(0, tier - 1) + Math.floor(rng() * 2),
      },
      doctrine: rng() > 0.5 ? 'SWIFT_RAID' : 'PHALANX',
    };
  }

  if (poi.type === 'MONSTER_LAIR') {
    const beastPool: UnitId[] = ['MINOTAUR', 'CYCLOPS', 'HYDRA', 'CHIMERA'];
    const chosenBeast = beastPool[Math.floor(rng() * beastPool.length)];
    return {
      units: {
        [chosenBeast]: Math.max(1, Math.floor(tier * 0.8 + rng() * 1.2)),
        HOPLITE: tier + Math.floor(rng() * 2),
      },
      doctrine: 'MYTHIC_ASSAULT',
    };
  }

  // ANCIENT_RUINS (light guardian force if attacked directly)
  return {
    units: {
      HOPLITE: 1 + tier,
      ARCHER: 1 + Math.floor(tier / 2),
    },
    doctrine: 'PHALANX',
  };
}

export type RuinsExplorationOutcome =
  | 'treasure'
  | 'relic_cache'
  | 'ambrosia_shrine'
  | 'mercenaries'
  | 'ambush'
  | 'clue';

export type RuinsExplorationResult = {
  seed: string;
  outcome: RuinsExplorationOutcome;
  winner: CombatOutcome;
  rewards: {
    wood: number;
    stone: number;
    grain: number;
    gold: number;
    relics: number;
    ambrosia: number;
  };
  survivingUnits: ArmyComposition;
  losses: ArmyComposition;
};

export function resolveRuinsExploration(params: {
  poi: PvePoiInput;
  units: ArmyComposition;
  seed: string;
  modifierContext?: ModifierContext;
}): RuinsExplorationResult {
  const { poi, units, seed, modifierContext } = params;
  const rng = alea(`${seed}:ruins:${poi.id}`);
  const roll = rng();
  const pveMult = getModifiedFactor(modifierContext, 'pve_reward', 1);
  const tier = Math.max(1, poi.tier);

  const normalized = normalizeArmyComposition(units);
  const cargoCap = computeFleetCapacity(
    normalized,
    getModifiedFactor(modifierContext, 'cargo_capacity', 1)
  ).totalCargoCapacity;

  const rewards = {
    wood: 0,
    stone: 0,
    grain: 0,
    gold: 0,
    relics: 0,
    ambrosia: 0,
  };
  const survivingUnits = cloneComp(normalized);
  const losses: ArmyComposition = {};
  let outcome: RuinsExplorationOutcome = 'clue';
  let winner: CombatOutcome = 'attacker';

  const capPhysical = () => {
    const total = rewards.wood + rewards.stone + rewards.grain + rewards.gold;
    if (total > cargoCap && total > 0 && cargoCap >= 0) {
      const ratio = cargoCap / total;
      rewards.wood = Math.floor(rewards.wood * ratio);
      rewards.stone = Math.floor(rewards.stone * ratio);
      rewards.grain = Math.floor(rewards.grain * ratio);
      rewards.gold = Math.floor(rewards.gold * ratio);
    }
  };

  if (roll < 0.3) {
    outcome = 'treasure';
    rewards.wood = Math.floor(poi.rewardWood * pveMult);
    rewards.stone = Math.floor(poi.rewardStone * pveMult);
    rewards.grain = Math.floor(poi.rewardGrain * pveMult);
    rewards.gold = Math.floor(poi.rewardGold * 1.2 * pveMult);
    rewards.ambrosia = Math.max(1, Math.floor(poi.rewardAmbrosia * 0.5));
    capPhysical();
  } else if (roll < 0.55) {
    outcome = 'relic_cache';
    rewards.relics = Math.max(1, Math.ceil(tier * pveMult));
    rewards.gold = Math.floor(poi.rewardGold * 0.6 * pveMult);
    rewards.ambrosia = Math.max(1, Math.floor(poi.rewardAmbrosia * 0.4));
    capPhysical();
  } else if (roll < 0.72) {
    outcome = 'ambrosia_shrine';
    rewards.ambrosia = Math.max(2, Math.floor(poi.rewardAmbrosia * pveMult));
    rewards.relics = tier >= 2 ? 1 : 0;
  } else if (roll < 0.85) {
    outcome = 'mercenaries';
    rewards.wood = Math.floor(poi.rewardWood * 0.5 * pveMult);
    rewards.gold = Math.floor(poi.rewardGold * 0.5 * pveMult);
    survivingUnits.HOPLITE = (survivingUnits.HOPLITE ?? 0) + tier;
    capPhysical();
  } else if (roll < 0.94) {
    outcome = 'ambush';
    winner = 'defender';
    for (const [id, count] of Object.entries(survivingUnits)) {
      const qty = count ?? 0;
      const lost = Math.max(1, Math.floor(qty * 0.3));
      const actualLost = Math.min(qty, lost);
      survivingUnits[id as UnitId] = qty - actualLost;
      if (survivingUnits[id as UnitId] === 0) delete survivingUnits[id as UnitId];
      addInto(losses, id as UnitId, actualLost);
    }
    rewards.relics = 1; // salvage from the ambush
  } else {
    outcome = 'clue';
    rewards.gold = Math.floor(poi.rewardGold * 0.35 * pveMult);
    rewards.ambrosia = Math.max(1, Math.floor(tier * 2));
    capPhysical();
  }

  return {
    seed,
    outcome,
    winner,
    rewards,
    survivingUnits,
    losses,
  };
}

export function resolvePveBonusRewards(params: {
  poi: PvePoiInput;
  winner: CombatOutcome;
  modifierContext?: ModifierContext;
  seed: string;
}): { relics: number; ambrosia: number } {
  const { poi, winner, modifierContext, seed } = params;
  if (winner !== 'attacker') return { relics: 0, ambrosia: 0 };

  const pveMult = getModifiedFactor(modifierContext, 'pve_reward', 1);
  const rng = alea(`${seed}:pve-bonus:${poi.id}`);
  const tier = Math.max(1, poi.tier);

  const ambrosia = Math.max(1, Math.round(poi.rewardAmbrosia * pveMult));
  let relics = 0;
  if (poi.type === 'MONSTER_LAIR') {
    relics = Math.max(1, Math.round((tier + (rng() > 0.5 ? 1 : 0)) * pveMult));
  } else if (poi.type === 'ANCIENT_RUINS') {
    relics = Math.max(1, Math.round(tier * pveMult));
  }

  return { relics, ambrosia };
}

export type ShareableReportPayload = {
  shareToken: string;
  embedTag: string;
  summary: {
    winner: CombatOutcome;
    terrain: TerrainType;
    isNaval: boolean;
    attackerDoctrine: DoctrineId;
    defenderDoctrine: DoctrineId;
    navalRounds: number;
    landRounds: number;
    transportsSunk: boolean;
    landBattleSkipped: boolean;
    attackerLosses: ArmyComposition;
    defenderLosses: ArmyComposition;
    attackerSurvivors: ArmyComposition;
    defenderSurvivors: ArmyComposition;
    rebuiltDefenses: DefenseComposition;
    loot: LootBreakdown;
    glory: number;
    navalPhase: NavalPhaseReport;
    landPhase: LandPhaseReport;
    ruinsOutcome?: RuinsExplorationOutcome;
  };
};

export function buildShareableReport(
  result: CombatResult,
  meta?: {
    reportId?: string;
    tokenSeed?: string;
    ruinsOutcome?: RuinsExplorationOutcome;
  }
): ShareableReportPayload {
  const rng = alea(meta?.tokenSeed ?? `${result.seed}:share`);
  const hexA = Math.floor(rng() * 0xffffffff).toString(16).padStart(8, '0');
  const hexB = Math.floor(rng() * 0xffffffff).toString(16).padStart(8, '0');
  const shareToken = `${hexA}${hexB}`;

  return {
    shareToken,
    embedTag: `[[report:${meta?.reportId ?? shareToken}]]`,
    summary: {
      winner: result.winner,
      terrain: result.terrain,
      isNaval: result.isNaval,
      attackerDoctrine: result.attackerDoctrine,
      defenderDoctrine: result.defenderDoctrine,
      navalRounds: result.navalPhase.rounds.length,
      landRounds: result.landPhase.rounds.length,
      transportsSunk: result.navalPhase.transportsSunk,
      landBattleSkipped: result.navalPhase.landBattleSkipped,
      attackerLosses: result.attackerTotalLosses,
      defenderLosses: result.defenderTotalLosses,
      attackerSurvivors: result.attackerFinalUnits,
      defenderSurvivors: result.defenderFinalUnits,
      rebuiltDefenses: result.rebuiltDefenses,
      loot: result.loot,
      glory: result.glory,
      navalPhase: result.navalPhase,
      landPhase: result.landPhase,
      ...(meta?.ruinsOutcome ? { ruinsOutcome: meta.ruinsOutcome } : {}),
    },
  };
}
