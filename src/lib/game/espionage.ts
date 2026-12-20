import alea from 'alea';
import type { BuildingLevelMap } from './engine';
import { hexDistance } from './map-generator';
import type { ArmyComposition, DefenseComposition } from './military';
import {
  collectModifiersForContext,
  evaluateModifiers,
  type ModifierContext,
} from './modifiers';
import type { AxialPoint } from './pathfinding';
import type { TechLevelMap } from './progression';
import {
  UNIT_REGISTRY,
  type DoctrineId,
  type RealmId,
  type UnitId,
} from './registries';

export type EspionageIntelTier = 0 | 1 | 2 | 3;

export type EspionagePayload = {
  resources?: {
    wood: number;
    stone: number;
    grain: number;
    gold: number;
    faith: number;
  };
  units?: ArmyComposition;
  defenses?: DefenseComposition;
  buildings?: BuildingLevelMap;
  techs?: TechLevelMap;
  defensiveDoctrine?: DoctrineId;
};

export type EspionageInput = {
  seed: string;
  attackerUnits: ArmyComposition;
  attackerModifierContext?: ModifierContext;
  defenderUnits: ArmyComposition;
  defenderDefenses: DefenseComposition;
  defenderModifierContext?: ModifierContext;
  defenderSnapshot: {
    resources: {
      wood: number;
      stone: number;
      grain: number;
      gold: number;
      faith: number;
    };
    units: ArmyComposition;
    defenses: DefenseComposition;
    buildings: BuildingLevelMap;
    techs: TechLevelMap;
    defensiveDoctrine: DoctrineId;
  };
};

export type EspionageResult = {
  seed: string;
  success: boolean;
  detected: boolean;
  intelTier: EspionageIntelTier;
  doctrineRevealed: boolean;
  scoutsLost: number;
  survivingUnits: ArmyComposition;
  payload: EspionagePayload;
  attackerScore: number;
  defenderScore: number;
  shareToken: string;
};

function computeScoutStrength(units: ArmyComposition): {
  effectivePower: number;
  totalUnits: number;
  dedicatedScouts: number;
} {
  let effectivePower = 0;
  let totalUnits = 0;
  let dedicatedScouts = 0;

  for (const [rawId, rawCount] of Object.entries(units)) {
    const qty = Math.max(0, Math.floor(rawCount ?? 0));
    if (qty <= 0) continue;
    const def = UNIT_REGISTRY[rawId as UnitId];
    if (!def) continue;

    totalUnits += qty;
    if (def.role === 'scout') {
      dedicatedScouts += qty;
      effectivePower += qty * 3.0;
    } else if (def.role === 'cavalry') {
      effectivePower += qty * 1.25;
    } else if (def.role === 'ranged') {
      effectivePower += qty * 1.0;
    } else {
      effectivePower += qty * 0.65;
    }
  }

  return { effectivePower, totalUnits, dedicatedScouts };
}

function removeLossesFromUnits(
  units: ArmyComposition,
  lossesToApply: number
): ArmyComposition {
  const out: ArmyComposition = {};
  for (const [k, v] of Object.entries(units)) {
    const qty = Math.max(0, Math.floor(v ?? 0));
    if (qty > 0) out[k as UnitId] = qty;
  }

  let remaining = Math.max(0, Math.floor(lossesToApply));
  if (remaining === 0) return out;

  // Remove dedicated scouts first, then remaining unit types deterministically
  const orderedIds = (Object.keys(out) as UnitId[]).sort((a, b) => {
    const aScout = UNIT_REGISTRY[a]?.role === 'scout' ? 0 : 1;
    const bScout = UNIT_REGISTRY[b]?.role === 'scout' ? 0 : 1;
    if (aScout !== bScout) return aScout - bScout;
    return a.localeCompare(b);
  });

  for (const id of orderedIds) {
    if (remaining <= 0) break;
    const have = out[id] ?? 0;
    const take = Math.min(have, remaining);
    const left = have - take;
    if (left <= 0) {
      delete out[id];
    } else {
      out[id] = left;
    }
    remaining -= take;
  }

  return out;
}

function evaluateTargetModifier(
  ctx: ModifierContext | undefined,
  target: 'espionage_power' | 'counter_espionage' | 'delphic_reveal' | 'oracle_range',
  base = 0
): number {
  if (!ctx) return base;
  const entries = collectModifiersForContext(ctx);
  if (entries.length === 0) return base;
  return evaluateModifiers({
    target,
    base,
    modifiers: entries,
    clamp: { min: 0 },
  }).final;
}

export function resolveEspionage(input: EspionageInput): EspionageResult {
  const rng = alea(`${input.seed}:espionage`);

  const atkScoutInfo = computeScoutStrength(input.attackerUnits);
  const atkEspionageMod = evaluateTargetModifier(
    input.attackerModifierContext,
    'espionage_power',
    0
  );
  const delphicReveal = evaluateTargetModifier(
    input.attackerModifierContext,
    'delphic_reveal',
    0
  );

  const defScoutInfo = computeScoutStrength(input.defenderUnits);
  const defCounterMod = evaluateTargetModifier(
    input.defenderModifierContext,
    'counter_espionage',
    0
  );
  const watchtowerCount = Math.max(
    0,
    Math.floor(input.defenderDefenses.WATCHTOWER ?? 0)
  );

  const attackerVariance = rng() * 1.5;
  const defenderVariance = rng() * 1.5;

  const attackerScore =
    atkEspionageMod * 2.0 +
    atkScoutInfo.effectivePower +
    delphicReveal * 4.0 +
    attackerVariance;

  const defenderScore =
    defCounterMod * 2.0 +
    defScoutInfo.dedicatedScouts * 2.0 +
    watchtowerCount * 0.5 +
    defenderVariance;

  const margin = attackerScore - defenderScore;

  let intelTier: EspionageIntelTier = 0;
  let success = false;
  let doctrineRevealed = false;
  let scoutsLost = 0;

  if (margin >= 6) {
    success = true;
    intelTier = 3;
    doctrineRevealed = true;
  } else if (margin >= 3) {
    success = true;
    intelTier = 2;
  } else if (margin >= 0) {
    success = true;
    intelTier = 1;
    if (margin < 1.2 && atkScoutInfo.totalUnits > 1 && rng() > 0.55) {
      scoutsLost = 1;
    }
  } else {
    success = false;
    intelTier = 0;
    const lossRatio = Math.min(
      1,
      Math.max(0.25, (defenderScore - attackerScore) / Math.max(1, defenderScore))
    );
    scoutsLost =
      atkScoutInfo.totalUnits > 0
        ? Math.max(
            1,
            Math.min(
              atkScoutInfo.totalUnits,
              Math.ceil(atkScoutInfo.totalUnits * lossRatio)
            )
          )
        : 0;
  }

  // APOLLO divine power (delphic_reveal) boosts reveal tier and reveals doctrine
  if (delphicReveal > 0) {
    const boosted = Math.min(
      3,
      Math.max(1, intelTier) + Math.floor(delphicReveal)
    ) as EspionageIntelTier;
    intelTier = boosted;
    success = true;
    if (intelTier >= 2 || delphicReveal >= 1) {
      doctrineRevealed = true;
    }
  }

  const detected = !success || scoutsLost > 0 || margin < 4;

  const payload: EspionagePayload = {};
  if (intelTier >= 1) {
    payload.resources = { ...input.defenderSnapshot.resources };
  }
  if (intelTier >= 2) {
    payload.units = { ...input.defenderSnapshot.units };
    payload.defenses = { ...input.defenderSnapshot.defenses };
  }
  if (intelTier >= 3) {
    payload.buildings = { ...input.defenderSnapshot.buildings };
    payload.techs = { ...input.defenderSnapshot.techs };
  }
  if (doctrineRevealed) {
    payload.defensiveDoctrine = input.defenderSnapshot.defensiveDoctrine;
  }

  const survivingUnits = removeLossesFromUnits(input.attackerUnits, scoutsLost);

  const tokenRng = alea(`${input.seed}:espionage:share`);
  const hexA = Math.floor(tokenRng() * 0xffffffff)
    .toString(16)
    .padStart(8, '0');
  const hexB = Math.floor(tokenRng() * 0xffffffff)
    .toString(16)
    .padStart(8, '0');

  return {
    seed: input.seed,
    success,
    detected,
    intelTier,
    doctrineRevealed,
    scoutsLost,
    survivingUnits,
    payload,
    attackerScore: Math.round(attackerScore * 100) / 100,
    defenderScore: Math.round(defenderScore * 100) / 100,
    shareToken: `${hexA}${hexB}`,
  };
}

export function computeOracleRange(modifierContext: ModifierContext): number {
  return Math.max(
    0,
    Math.floor(evaluateTargetModifier(modifierContext, 'oracle_range', 0))
  );
}

export type OracleExpeditionCandidate = {
  id: string;
  userId: string;
  ownerUsername?: string | null;
  originRealm: RealmId;
  targetRealm: RealmId;
  targetQ: number;
  targetR: number;
  missionType: string;
  status: 'OUTBOUND' | 'RETURNING' | 'RECALLED' | 'COMPLETED';
  isNaval: boolean;
  path: AxialPoint[];
  departedAt: Date;
  arrivesAt: Date;
  returnAt: Date | null;
};

export type OracleDetectedMovement = {
  expeditionId: string;
  ownerUserId: string;
  ownerUsername: string | null;
  missionType: string;
  status: 'OUTBOUND' | 'RETURNING' | 'RECALLED';
  isNaval: boolean;
  originRealm: RealmId;
  targetRealm: RealmId;
  targetHex: AxialPoint;
  currentHex: AxialPoint;
  distance: number;
  departedAt: string;
  arrivesAt: string;
  returnAt: string | null;
};

export function interpolateExpeditionHex(
  exp: Pick<
    OracleExpeditionCandidate,
    'path' | 'status' | 'departedAt' | 'arrivesAt' | 'returnAt' | 'targetQ' | 'targetR'
  >,
  now: Date
): AxialPoint {
  const path = exp.path;
  if (!Array.isArray(path) || path.length === 0) {
    return { q: exp.targetQ, r: exp.targetR };
  }
  if (path.length === 1) {
    return path[0];
  }

  const nowMs = now.getTime();
  let legPath: AxialPoint[] = path;
  let startMs = exp.departedAt.getTime();
  let endMs = exp.arrivesAt.getTime();

  if (exp.status === 'RETURNING') {
    legPath = [...path].reverse();
    startMs = exp.arrivesAt.getTime();
    endMs = (exp.returnAt ?? exp.arrivesAt).getTime();
  } else if (exp.status === 'RECALLED') {
    legPath = path; // Recall stores reversed path from current point to origin
    startMs = exp.departedAt.getTime();
    endMs = (exp.returnAt ?? exp.departedAt).getTime();
  }

  const duration = Math.max(1, endMs - startMs);
  const progress = Math.min(1, Math.max(0, (nowMs - startMs) / duration));
  const idx = Math.min(
    legPath.length - 1,
    Math.max(0, Math.round(progress * (legPath.length - 1)))
  );
  return legPath[idx];
}

export function scanMovementsInOracleRange(params: {
  polisHex: AxialPoint;
  oracleRange: number;
  realm: RealmId;
  scannerUserId: string;
  expeditions: OracleExpeditionCandidate[];
  now: Date;
}): OracleDetectedMovement[] {
  const { polisHex, oracleRange, realm, scannerUserId, expeditions, now } = params;
  if (oracleRange <= 0) return [];

  const detected: OracleDetectedMovement[] = [];

  for (const exp of expeditions) {
    if (exp.userId === scannerUserId) continue;
    if (exp.status === 'COMPLETED') continue;
    if (exp.originRealm !== realm && exp.targetRealm !== realm) continue;

    const currentHex = interpolateExpeditionHex(exp, now);
    const distance = hexDistance(polisHex, currentHex);

    if (distance <= oracleRange) {
      detected.push({
        expeditionId: exp.id,
        ownerUserId: exp.userId,
        ownerUsername: exp.ownerUsername ?? null,
        missionType: exp.missionType,
        status: exp.status,
        isNaval: exp.isNaval,
        originRealm: exp.originRealm,
        targetRealm: exp.targetRealm,
        targetHex: { q: exp.targetQ, r: exp.targetR },
        currentHex,
        distance,
        departedAt: exp.departedAt.toISOString(),
        arrivesAt: exp.arrivesAt.toISOString(),
        returnAt: exp.returnAt ? exp.returnAt.toISOString() : null,
      });
    }
  }

  detected.sort((a, b) => a.distance - b.distance || a.arrivesAt.localeCompare(b.arrivesAt));
  return detected;
}
