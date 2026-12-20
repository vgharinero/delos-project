import alea from 'alea';
import { z } from 'zod';
import { countTotalUnits, type ArmyComposition } from './military';
import {
  collectModifiersForContext,
  evaluateModifiers,
  type ModifierContext,
} from './modifiers';
import {
  UNIT_REGISTRY,
  type EraNumber,
  type RealmId,
  type UnitId,
} from './registries';

export const TITAN_KEYS = ['kronos', 'typhon', 'atlas'] as const;
export const TitanKeySchema = z.enum(TITAN_KEYS);
export type TitanKey = z.infer<typeof TitanKeySchema>;

export const TITAN_STATUSES = [
  'ANNOUNCED',
  'ACTIVE',
  'DEFEATED',
  'EXPIRED',
] as const;
export const TitanStatusSchema = z.enum(TITAN_STATUSES);
export type TitanStatus = z.infer<typeof TitanStatusSchema>;

export type TitanTemplate = {
  key: TitanKey;
  nameKey: string;
  preferredRealm: RealmId;
  defaultMaxHp: number;
  counterPower: number;
  rewardPool: {
    relics: number;
    ambrosia: number;
    glory: number;
  };
  titleCosmeticId: string;
};

export const TITAN_TEMPLATES: Record<TitanKey, TitanTemplate> = {
  kronos: {
    key: 'kronos',
    nameKey: 'titans.kronos.name',
    preferredRealm: 'TARTARUS',
    defaultMaxHp: 25000,
    counterPower: 420,
    rewardPool: {
      relics: 20,
      ambrosia: 120,
      glory: 1000,
    },
    titleCosmeticId: 'title_slayer_of_kronos',
  },
  typhon: {
    key: 'typhon',
    nameKey: 'titans.typhon.name',
    preferredRealm: 'SKY',
    defaultMaxHp: 35000,
    counterPower: 560,
    rewardPool: {
      relics: 28,
      ambrosia: 160,
      glory: 1400,
    },
    titleCosmeticId: 'title_slayer_of_typhon',
  },
  atlas: {
    key: 'atlas',
    nameKey: 'titans.atlas.name',
    preferredRealm: 'OLYMPUS',
    defaultMaxHp: 30000,
    counterPower: 480,
    rewardPool: {
      relics: 24,
      ambrosia: 140,
      glory: 1200,
    },
    titleCosmeticId: 'title_slayer_of_atlas',
  },
};

export const ALL_TITAN_TEMPLATES: TitanTemplate[] = Object.values(TITAN_TEMPLATES);

export const TITAN_ERA_DAMAGE_MULTIPLIER: Record<EraNumber, number> = {
  1: 0.25,
  2: 0.4,
  3: 0.65,
  4: 1.0,
};

/**
 * Pure lazy zero-cron lifecycle transition resolver for World Titans.
 */
export function resolveTitanLifecycleStatus(
  titan: {
    status: TitanStatus;
    currentHp: number;
    startsAt: Date;
    endsAt: Date;
  },
  now: Date
): TitanStatus {
  if (titan.status === 'DEFEATED' || titan.status === 'EXPIRED') {
    return titan.status;
  }
  if (titan.currentHp <= 0) {
    return 'DEFEATED';
  }
  const nowMs = now.getTime();
  if (nowMs >= titan.endsAt.getTime()) {
    return 'EXPIRED';
  }
  if (nowMs >= titan.startsAt.getTime()) {
    return 'ACTIVE';
  }
  return 'ANNOUNCED';
}

export type TitanAttackInput = {
  titanKey: TitanKey;
  titanCurrentHp: number;
  units: ArmyComposition;
  era: EraNumber;
  modifierContext: ModifierContext;
  seed: string;
};

export type TitanAttackResult = {
  rawPower: number;
  eraMultiplier: number;
  titanDamageMultiplier: number;
  damageDealt: number;
  actualHpDeducted: number;
  titanRemainingHp: number;
  killingBlow: boolean;
  gloryGained: number;
  losses: ArmyComposition;
  survivingUnits: ArmyComposition;
};

/**
 * Computes a deterministic siege strike against a World Titan.
 * Applies `titan_damage` modifiers via the composable Modifier Pipeline
 * (including `TITAN_SLAYER_RITES` devotion: +15% per level) and Era scaling.
 */
export function computeTitanAttack(input: TitanAttackInput): TitanAttackResult {
  const template = TITAN_TEMPLATES[input.titanKey];
  const modifiers = collectModifiersForContext(input.modifierContext);

  const heroPowerMult = evaluateModifiers({
    target: 'hero_power',
    base: 1,
    modifiers,
    clamp: { min: 0.5, max: 5 },
  }).final;

  const mythicPowerMult = evaluateModifiers({
    target: 'mythic_power',
    base: 1,
    modifiers,
    clamp: { min: 0.5, max: 5 },
  }).final;

  let rawPower = 0;
  let totalDurability = 0;

  for (const [rawId, rawCount] of Object.entries(input.units)) {
    const qty = Math.max(0, Math.floor(rawCount ?? 0));
    if (qty <= 0) continue;
    const def = UNIT_REGISTRY[rawId as UnitId];
    if (!def) continue;

    let unitAtk = def.attack;
    if (def.family === 'hero') unitAtk *= heroPowerMult;
    if (def.family === 'mythic') unitAtk *= mythicPowerMult;
    // Slight bonus for siege & mythic against colossi
    if (def.role === 'siege' || def.role === 'mythic') {
      unitAtk *= 1.15;
    }

    rawPower += unitAtk * qty;
    totalDurability += Math.max(1, def.defense + def.hp * 0.25) * qty;
  }

  const totalUnits = countTotalUnits(input.units);
  if (totalUnits <= 0 || rawPower <= 0 || input.titanCurrentHp <= 0) {
    return {
      rawPower: 0,
      eraMultiplier: TITAN_ERA_DAMAGE_MULTIPLIER[input.era],
      titanDamageMultiplier: 1,
      damageDealt: 0,
      actualHpDeducted: 0,
      titanRemainingHp: Math.max(0, input.titanCurrentHp),
      killingBlow: false,
      gloryGained: 0,
      losses: {},
      survivingUnits: { ...input.units },
    };
  }

  const eraMultiplier = TITAN_ERA_DAMAGE_MULTIPLIER[input.era];
  const titanDamageEval = evaluateModifiers({
    target: 'titan_damage',
    base: 1,
    modifiers,
    clamp: { min: 0.25, max: 10 },
  });

  const rng = alea(input.seed);
  const variance = 0.95 + rng() * 0.1;

  const damageDealt = Math.max(
    1,
    Math.round(rawPower * eraMultiplier * titanDamageEval.final * variance)
  );
  const actualHpDeducted = Math.min(Math.max(0, input.titanCurrentHp), damageDealt);
  const titanRemainingHp = Math.max(0, input.titanCurrentHp - actualHpDeducted);
  const killingBlow = titanRemainingHp === 0 && input.titanCurrentHp > 0;

  // Deterministic proportional losses capped so meaningful forces survive
  const lossRatio = Math.min(
    0.65,
    Math.max(0.05, template.counterPower / (template.counterPower + totalDurability * 1.4))
  );

  const losses: ArmyComposition = {};
  const survivingUnits: ArmyComposition = {};
  for (const [rawId, rawCount] of Object.entries(input.units)) {
    const unitId = rawId as UnitId;
    const qty = Math.max(0, Math.floor(rawCount ?? 0));
    if (qty <= 0) continue;
    const lost = Math.min(qty, Math.floor(qty * lossRatio + rng() * 0.45));
    const kept = qty - lost;
    if (lost > 0) losses[unitId] = lost;
    if (kept > 0) survivingUnits[unitId] = kept;
  }

  const gloryGained = Math.max(
    1,
    Math.round(actualHpDeducted * 0.05) + (killingBlow ? 150 : 0)
  );

  return {
    rawPower: Math.round(rawPower),
    eraMultiplier,
    titanDamageMultiplier: titanDamageEval.final,
    damageDealt,
    actualHpDeducted,
    titanRemainingHp,
    killingBlow,
    gloryGained,
    losses,
    survivingUnits,
  };
}

export type TitanRewardParticipant = {
  userId: string;
  damage: number;
  modifierContext?: ModifierContext;
};

export type TitanRewardPayout = {
  userId: string;
  damage: number;
  damageShare: number;
  relicsAwarded: number;
  ambrosiaAwarded: number;
  gloryAwarded: number;
  titleUnlocked: string | null;
};

/**
 * Computes idempotent reward distribution when a World Titan is DEFEATED or EXPIRED.
 * Applies `titan_relic_loot` modifier per player (e.g. `TITAN_SLAYER_RITES`: +12%/level).
 * Top contributor earns the Titan's slayer title cosmetic upon DEFEATED.
 */
export function computeTitanRewardDistribution(params: {
  titanKey: TitanKey;
  status: TitanStatus;
  participants: TitanRewardParticipant[];
}): TitanRewardPayout[] {
  if (params.status !== 'DEFEATED' && params.status !== 'EXPIRED') {
    return [];
  }

  const valid = params.participants
    .filter((p) => p.damage > 0)
    .sort((a, b) => b.damage - a.damage || a.userId.localeCompare(b.userId));

  if (valid.length === 0) return [];

  const template = TITAN_TEMPLATES[params.titanKey];
  const totalDamage = valid.reduce((acc, p) => acc + p.damage, 0);
  const statusFactor = params.status === 'DEFEATED' ? 1 : 0.35;

  return valid.map((p, idx) => {
    const share = p.damage / totalDamage;
    const mods = p.modifierContext
      ? collectModifiersForContext(p.modifierContext)
      : [];
    const relicLootMult = evaluateModifiers({
      target: 'titan_relic_loot',
      base: 1,
      modifiers: mods,
      clamp: { min: 1, max: 5 },
    }).final;

    const rawRelics = template.rewardPool.relics * statusFactor * share * relicLootMult;
    const rawAmbrosia = template.rewardPool.ambrosia * statusFactor * share;
    const rawGlory = template.rewardPool.glory * statusFactor * share;

    const relicsAwarded =
      params.status === 'DEFEATED' ? Math.max(1, Math.round(rawRelics)) : Math.floor(rawRelics);
    const ambrosiaAwarded =
      params.status === 'DEFEATED'
        ? Math.max(1, Math.round(rawAmbrosia))
        : Math.floor(rawAmbrosia);
    const gloryAwarded = Math.max(1, Math.round(rawGlory));

    const isTopContributor = idx === 0 && params.status === 'DEFEATED';
    const titleUnlocked = isTopContributor ? template.titleCosmeticId : null;

    return {
      userId: p.userId,
      damage: p.damage,
      damageShare: share,
      relicsAwarded,
      ambrosiaAwarded,
      gloryAwarded,
      titleUnlocked,
    };
  });
}
