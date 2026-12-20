import { evaluateModifiers, type ModifierEntry } from './modifiers';
import type { BuildingLevelMap } from './engine';
import type { DevotionLevelMap, TechLevelMap } from './progression';
import {
  DEFENSE_REGISTRY,
  UNIT_REGISTRY,
  type DefenseId,
  type EraNumber,
  type MajorGodId,
  type MilitaryCost,
  type MilitaryPrerequisites,
  type MinorGodId,
  type UnitId,
} from './registries';

export const MILITARY_CANCEL_REFUND_RATIO = 0.8;

export type ArmyComposition = Partial<Record<UnitId, number>>;
export type DefenseComposition = Partial<Record<DefenseId, number>>;

export type RecruitmentKind = 'unit' | 'defense';

export type MilitaryValidationErrorCode =
  | 'INVALID_ENTITY'
  | 'INVALID_QUANTITY'
  | 'ERA_REQUIREMENT_NOT_MET'
  | 'BUILDING_REQUIREMENT_NOT_MET'
  | 'TECH_REQUIREMENT_NOT_MET'
  | 'DEVOTION_REQUIREMENT_NOT_MET'
  | 'MAJOR_GOD_MISMATCH'
  | 'MINOR_GOD_NOT_OWNED'
  | 'INSUFFICIENT_RESOURCES'
  | 'INSUFFICIENT_FAITH'
  | 'INSUFFICIENT_RELICS'
  | 'EMPTY_ARMY'
  | 'INSUFFICIENT_UNITS'
  | 'NAVAL_TRANSPORT_REQUIRED'
  | 'INSUFFICIENT_TRANSPORT_CAPACITY'
  | 'REALM_CROSSING_LOCKED'
  | 'INVALID_MISSION_COMPOSITION';

export type PrerequisiteCheckResult =
  | { ok: true }
  | {
      ok: false;
      errorCode: MilitaryValidationErrorCode;
      errorMessage: string;
      missing: string[];
    };

function checkPrerequisites(params: {
  minEra: EraNumber;
  prerequisites: MilitaryPrerequisites;
  polisEra: EraNumber;
  buildingLevels: BuildingLevelMap;
  techLevels: TechLevelMap;
  devotionLevels: DevotionLevelMap;
  majorGod: MajorGodId;
  minorGods: MinorGodId[];
}): PrerequisiteCheckResult {
  const {
    minEra,
    prerequisites,
    polisEra,
    buildingLevels,
    techLevels,
    devotionLevels,
    majorGod,
    minorGods,
  } = params;

  const missing: string[] = [];
  let firstCode: MilitaryValidationErrorCode | null = null;
  let firstMessage = '';

  const record = (code: MilitaryValidationErrorCode, msg: string, key: string) => {
    missing.push(key);
    if (!firstCode) {
      firstCode = code;
      firstMessage = msg;
    }
  };

  if (polisEra < minEra) {
    record('ERA_REQUIREMENT_NOT_MET', `Requires Era ${minEra}`, `ERA:${minEra}`);
  }

  for (const req of prerequisites.buildings) {
    if ((buildingLevels[req.type] ?? 0) < req.level) {
      record(
        'BUILDING_REQUIREMENT_NOT_MET',
        `Requires ${req.type} level ${req.level}`,
        `BUILDING:${req.type}:${req.level}`
      );
    }
  }

  for (const req of prerequisites.techs) {
    if ((techLevels[req.techId] ?? 0) < req.level) {
      record(
        'TECH_REQUIREMENT_NOT_MET',
        `Requires tech ${req.techId} level ${req.level}`,
        `TECH:${req.techId}:${req.level}`
      );
    }
  }

  for (const req of prerequisites.devotions) {
    if ((devotionLevels[req.devotionId] ?? 0) < req.level) {
      record(
        'DEVOTION_REQUIREMENT_NOT_MET',
        `Requires devotion ${req.devotionId} level ${req.level}`,
        `DEVOTION:${req.devotionId}:${req.level}`
      );
    }
  }

  if (prerequisites.majorGod && majorGod !== prerequisites.majorGod) {
    record(
      'MAJOR_GOD_MISMATCH',
      `Requires major god ${prerequisites.majorGod}`,
      `MAJOR_GOD:${prerequisites.majorGod}`
    );
  }

  if (prerequisites.minorGod && !minorGods.includes(prerequisites.minorGod)) {
    record(
      'MINOR_GOD_NOT_OWNED',
      `Requires minor god ${prerequisites.minorGod}`,
      `MINOR_GOD:${prerequisites.minorGod}`
    );
  }

  if (firstCode) {
    return {
      ok: false,
      errorCode: firstCode,
      errorMessage: firstMessage,
      missing,
    };
  }

  return { ok: true };
}

export function validateUnitPrerequisites(params: {
  unitId: UnitId;
  polisEra: EraNumber;
  buildingLevels: BuildingLevelMap;
  techLevels: TechLevelMap;
  devotionLevels: DevotionLevelMap;
  majorGod: MajorGodId;
  minorGods: MinorGodId[];
}): PrerequisiteCheckResult {
  const def = UNIT_REGISTRY[params.unitId];
  return checkPrerequisites({
    minEra: def.minEra,
    prerequisites: def.prerequisites,
    polisEra: params.polisEra,
    buildingLevels: params.buildingLevels,
    techLevels: params.techLevels,
    devotionLevels: params.devotionLevels,
    majorGod: params.majorGod,
    minorGods: params.minorGods,
  });
}

export function validateDefensePrerequisites(params: {
  defenseId: DefenseId;
  polisEra: EraNumber;
  buildingLevels: BuildingLevelMap;
  techLevels: TechLevelMap;
  devotionLevels: DevotionLevelMap;
  majorGod: MajorGodId;
  minorGods: MinorGodId[];
}): PrerequisiteCheckResult {
  const def = DEFENSE_REGISTRY[params.defenseId];
  return checkPrerequisites({
    minEra: def.minEra,
    prerequisites: def.prerequisites,
    polisEra: params.polisEra,
    buildingLevels: params.buildingLevels,
    techLevels: params.techLevels,
    devotionLevels: params.devotionLevels,
    majorGod: params.majorGod,
    minorGods: params.minorGods,
  });
}

export function getRecruitmentCost(
  kind: RecruitmentKind,
  entityId: UnitId | DefenseId,
  quantity: number
): MilitaryCost {
  const qty = Math.max(0, Math.floor(quantity));
  const base =
    kind === 'unit'
      ? UNIT_REGISTRY[entityId as UnitId].cost
      : DEFENSE_REGISTRY[entityId as DefenseId].cost;

  return {
    wood: base.wood * qty,
    stone: base.stone * qty,
    grain: base.grain * qty,
    gold: base.gold * qty,
    faith: base.faith * qty,
    relics: base.relics * qty,
  };
}

export function getUnitQueueCancelRefund(
  kind: RecruitmentKind,
  entityId: UnitId | DefenseId,
  remainingCount: number
): MilitaryCost {
  const full = getRecruitmentCost(kind, entityId, Math.max(0, Math.floor(remainingCount)));
  return {
    wood: Math.floor(full.wood * MILITARY_CANCEL_REFUND_RATIO),
    stone: Math.floor(full.stone * MILITARY_CANCEL_REFUND_RATIO),
    grain: Math.floor(full.grain * MILITARY_CANCEL_REFUND_RATIO),
    gold: Math.floor(full.gold * MILITARY_CANCEL_REFUND_RATIO),
    faith: Math.floor(full.faith * MILITARY_CANCEL_REFUND_RATIO),
    relics: Math.floor(full.relics * MILITARY_CANCEL_REFUND_RATIO),
  };
}

export function canAffordMilitaryCost(
  available: MilitaryCost,
  cost: MilitaryCost
): { ok: true } | { ok: false; errorCode: MilitaryValidationErrorCode; errorMessage: string } {
  if (
    available.wood < cost.wood ||
    available.stone < cost.stone ||
    available.grain < cost.grain ||
    available.gold < cost.gold
  ) {
    return {
      ok: false,
      errorCode: 'INSUFFICIENT_RESOURCES',
      errorMessage: 'Insufficient physical resources',
    };
  }
  if (available.faith < cost.faith) {
    return {
      ok: false,
      errorCode: 'INSUFFICIENT_FAITH',
      errorMessage: 'Insufficient faith',
    };
  }
  if (available.relics < cost.relics) {
    return {
      ok: false,
      errorCode: 'INSUFFICIENT_RELICS',
      errorMessage: 'Insufficient relics',
    };
  }
  return { ok: true };
}

export function getUnitDurationSeconds(params: {
  kind: RecruitmentKind;
  entityId: UnitId | DefenseId;
  buildingLevels: BuildingLevelMap;
  buildSpeed: number;
  modifiers?: ModifierEntry[];
}): number {
  const { kind, entityId, buildingLevels, buildSpeed, modifiers = [] } = params;
  const def =
    kind === 'unit'
      ? UNIT_REGISTRY[entityId as UnitId]
      : DEFENSE_REGISTRY[entityId as DefenseId];

  const baseSeconds =
    kind === 'unit'
      ? UNIT_REGISTRY[entityId as UnitId].trainTimeSeconds
      : DEFENSE_REGISTRY[entityId as DefenseId].buildTimeSeconds;

  const buildingLevel = Math.max(1, buildingLevels[def.building] ?? 1);
  // Up to 50% speed reduction at high barracks/shipyard/temple/wall levels
  const buildingFactor = Math.max(0.5, 1 - (buildingLevel - 1) * 0.035);
  const speed = Math.max(0.1, buildSpeed);

  const result = evaluateModifiers({
    target: 'build_time',
    base: baseSeconds,
    modifiers: [
      ...modifiers,
      {
        source: 'era',
        sourceId: 'military_building_level',
        target: 'build_time',
        operation: 'mul',
        value: buildingFactor,
      },
      {
        source: 'server_config',
        sourceId: 'server_build_speed',
        target: 'build_time',
        operation: 'mul',
        value: 1 / speed,
      },
    ],
    clamp: { min: 3 },
  });

  return Math.max(3, Math.round(result.final));
}

export function computeArmyWorkersUsed(unitCounts: ArmyComposition): number {
  let total = 0;
  for (const [unitId, count] of Object.entries(unitCounts)) {
    const qty = Math.max(0, Math.floor(count ?? 0));
    if (qty <= 0) continue;
    const def = UNIT_REGISTRY[unitId as UnitId];
    if (!def) continue;
    total += def.workersCost * qty;
  }
  return total;
}

export function computeArmyGrainUpkeep(unitCounts: ArmyComposition): number {
  let total = 0;
  for (const [unitId, count] of Object.entries(unitCounts)) {
    const qty = Math.max(0, Math.floor(count ?? 0));
    if (qty <= 0) continue;
    const def = UNIT_REGISTRY[unitId as UnitId];
    if (!def) continue;
    total += def.grainUpkeepPerHour * qty;
  }
  return Math.round(total * 100) / 100;
}

export function countTotalUnits(unitCounts: ArmyComposition): number {
  let total = 0;
  for (const count of Object.values(unitCounts)) {
    total += Math.max(0, Math.floor(count ?? 0));
  }
  return total;
}

export type FleetCapacitySummary = {
  totalCargoCapacity: number;
  totalTransportSlots: number;
  usedTransportSlots: number;
  hasSufficientTransports: boolean;
  totalUnits: number;
  landUnitCount: number;
  navalUnitCount: number;
  warshipCount: number;
  transportCount: number;
  scoutShipCount: number;
  colonyShipCount: number;
  slowestSpeed: number;
  hasAnyNavalUnit: boolean;
};

export function computeFleetCapacity(
  unitCounts: ArmyComposition,
  cargoMultiplier = 1
): FleetCapacitySummary {
  let rawCargo = 0;
  let totalTransportSlots = 0;
  let usedTransportSlots = 0;
  let landUnitCount = 0;
  let navalUnitCount = 0;
  let warshipCount = 0;
  let transportCount = 0;
  let scoutShipCount = 0;
  let colonyShipCount = 0;
  let slowestSpeed = Infinity;

  for (const [rawId, rawCount] of Object.entries(unitCounts)) {
    const qty = Math.max(0, Math.floor(rawCount ?? 0));
    if (qty <= 0) continue;
    const def = UNIT_REGISTRY[rawId as UnitId];
    if (!def) continue;

    rawCargo += def.cargoCapacity * qty;
    slowestSpeed = Math.min(slowestSpeed, def.speed);

    if (def.isNaval) {
      navalUnitCount += qty;
      if (def.role === 'transport') {
        transportCount += qty;
        totalTransportSlots += def.transportSlots * qty;
      } else if (def.role === 'warship' || def.family === 'mythic') {
        warshipCount += qty;
      } else if (def.role === 'scout') {
        scoutShipCount += qty;
      } else if (def.role === 'colony') {
        colonyShipCount += qty;
      }
    } else {
      landUnitCount += qty;
      usedTransportSlots += def.transportWeight * qty;
    }
  }

  const totalCargoCapacity = Math.floor(rawCargo * Math.max(0.1, cargoMultiplier));
  const totalUnits = landUnitCount + navalUnitCount;

  return {
    totalCargoCapacity,
    totalTransportSlots,
    usedTransportSlots,
    hasSufficientTransports: usedTransportSlots <= totalTransportSlots,
    totalUnits,
    landUnitCount,
    navalUnitCount,
    warshipCount,
    transportCount,
    scoutShipCount,
    colonyShipCount,
    slowestSpeed: Number.isFinite(slowestSpeed) ? slowestSpeed : 1,
    hasAnyNavalUnit: navalUnitCount > 0,
  };
}

export function normalizeArmyComposition(input: ArmyComposition): ArmyComposition {
  const out: ArmyComposition = {};
  for (const [rawId, rawCount] of Object.entries(input)) {
    const qty = Math.floor(rawCount ?? 0);
    if (qty > 0 && rawId in UNIT_REGISTRY) {
      out[rawId as UnitId] = qty;
    }
  }
  return out;
}

export function validateCompositionForMission(params: {
  units: ArmyComposition;
  ownedUnits: ArmyComposition;
  requiresNaval: boolean;
  isCrossRealm: boolean;
  devotionLevels: DevotionLevelMap;
}): { ok: true; capacity: FleetCapacitySummary } | { ok: false; errorCode: MilitaryValidationErrorCode; errorMessage: string } {
  const { units, ownedUnits, requiresNaval, isCrossRealm, devotionLevels } = params;
  const capacity = computeFleetCapacity(units);

  if (capacity.totalUnits <= 0) {
    return {
      ok: false,
      errorCode: 'EMPTY_ARMY',
      errorMessage: 'Expedition must include at least one unit',
    };
  }

  for (const [rawId, count] of Object.entries(units)) {
    const qty = Math.floor(count ?? 0);
    if (qty <= 0) continue;
    const owned = Math.floor(ownedUnits[rawId as UnitId] ?? 0);
    if (owned < qty) {
      return {
        ok: false,
        errorCode: 'INSUFFICIENT_UNITS',
        errorMessage: `Not enough ${rawId} units (need ${qty}, have ${owned})`,
      };
    }
  }

  if (isCrossRealm && (devotionLevels.REALM_CROSSING_RITE ?? 0) < 1) {
    return {
      ok: false,
      errorCode: 'REALM_CROSSING_LOCKED',
      errorMessage: 'Cross-realm expeditions require the Realm Crossing Rite devotion',
    };
  }

  if (requiresNaval) {
    if (capacity.landUnitCount > 0 && !capacity.hasSufficientTransports) {
      return {
        ok: false,
        errorCode: 'INSUFFICIENT_TRANSPORT_CAPACITY',
        errorMessage: `Need ${capacity.usedTransportSlots} transport slots for land units, have ${capacity.totalTransportSlots}`,
      };
    }
    if (!capacity.hasAnyNavalUnit) {
      return {
        ok: false,
        errorCode: 'NAVAL_TRANSPORT_REQUIRED',
        errorMessage: 'Cross-island voyages require ships',
      };
    }
  } else {
    // Same-island land march cannot send pure ships without land units
    if (capacity.landUnitCount <= 0 && capacity.navalUnitCount > 0) {
      return {
        ok: false,
        errorCode: 'INVALID_MISSION_COMPOSITION',
        errorMessage: 'Naval ships cannot march across land without land units',
      };
    }
  }

  return { ok: true, capacity };
}
