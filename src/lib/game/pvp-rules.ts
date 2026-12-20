import { getUpgradeCost } from './engine';
import type { ArmyComposition, DefenseComposition } from './military';
import { getDevotionFaithCost, getTechCost } from './progression';
import {
  BUILDING_REGISTRY,
  DEFENSE_REGISTRY,
  DEVOTION_REGISTRY,
  TECH_REGISTRY,
  UNIT_REGISTRY,
  type BuildingId,
  type DefenseId,
  type DevotionId,
  type NightTruceMode,
  type TechId,
  type UnitId,
} from './registries';

export type NightTruceConfig = {
  nightTruceMode?: NightTruceMode;
  mode?: NightTruceMode;
  nightTruceStartHour?: number;
  startHour?: number;
  nightTruceEndHour?: number;
  endHour?: number;
};

export type NightTruceEvaluation = {
  active: boolean;
  mode: NightTruceMode;
  blocked: boolean;
  defenderBonusMultiplier: number;
  arrivalUtcHour: number;
};

export function isHourInNightWindow(
  hour: number,
  startHour: number,
  endHour: number
): boolean {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const start = ((Math.floor(startHour) % 24) + 24) % 24;
  const end = ((Math.floor(endHour) % 24) + 24) % 24;

  if (start === end) return false;
  if (start < end) {
    return h >= start && h < end;
  }
  // Midnight wrap (e.g. 23 -> 7)
  return h >= start || h < end;
}

export function evaluateNightTruce(
  config: NightTruceConfig,
  arrivalDate: Date,
  options?: { isPersonalPolis?: boolean }
): NightTruceEvaluation {
  const mode: NightTruceMode = config.nightTruceMode ?? config.mode ?? 'OFF';
  const startHour = config.nightTruceStartHour ?? config.startHour ?? 0;
  const endHour = config.nightTruceEndHour ?? config.endHour ?? 7;
  const isPersonalPolis = options?.isPersonalPolis ?? true;
  const arrivalUtcHour = arrivalDate.getUTCHours();

  if (mode === 'OFF') {
    return {
      active: false,
      mode,
      blocked: false,
      defenderBonusMultiplier: 1,
      arrivalUtcHour,
    };
  }

  const inWindow = isHourInNightWindow(arrivalUtcHour, startHour, endHour);
  if (!inWindow) {
    return {
      active: false,
      mode,
      blocked: false,
      defenderBonusMultiplier: 1,
      arrivalUtcHour,
    };
  }

  if (mode === 'DEFENSE_BONUS') {
    return {
      active: true,
      mode,
      blocked: false,
      defenderBonusMultiplier: isPersonalPolis ? 2 : 1,
      arrivalUtcHour,
    };
  }

  // STRICT_BLOCK blocks PvP arrival to personal polises during night window
  return {
    active: true,
    mode,
    blocked: isPersonalPolis,
    defenderBonusMultiplier: 1,
    arrivalUtcHour,
  };
}

export type NewbieProtectionConfig = {
  newbieProtectionEnabled?: boolean;
  enabled?: boolean;
  newbieProtectionMaxPoints?: number;
  maxPoints?: number;
  newbieProtectionRatio?: number;
  ratio?: number;
};

export type NewbieProtectionEvaluation = {
  protected: boolean;
  defenderIsNewbie: boolean;
  reason: 'NEWBIE_PROTECTION_ACTIVE' | null;
};

export function isAccountNewbieProtected(
  config: NewbieProtectionConfig,
  points: number,
  brokenAt: Date | null | undefined
): boolean {
  const enabled = config.newbieProtectionEnabled ?? config.enabled ?? true;
  const maxPoints = config.newbieProtectionMaxPoints ?? config.maxPoints ?? 500;
  if (!enabled) return false;
  if (brokenAt) return false;
  return points < maxPoints;
}

export function evaluateNewbieProtection(
  config: NewbieProtectionConfig,
  attackerPoints: number,
  defenderPoints: number,
  defenderBrokenAt: Date | null | undefined,
  defenderCreatedAt: Date | null | undefined
): NewbieProtectionEvaluation {
  const enabled = config.newbieProtectionEnabled ?? config.enabled ?? true;
  const maxPoints = config.newbieProtectionMaxPoints ?? config.maxPoints ?? 500;
  const ratio = Math.max(
    0,
    Math.min(1, config.newbieProtectionRatio ?? config.ratio ?? 0.2)
  );

  // Unused timestamp retained for future account-age grace windows; verified valid if provided
  void defenderCreatedAt;

  if (!enabled) {
    return { protected: false, defenderIsNewbie: false, reason: null };
  }

  if (defenderBrokenAt) {
    return { protected: false, defenderIsNewbie: false, reason: null };
  }

  const defenderIsNewbie = defenderPoints < maxPoints;
  if (!defenderIsNewbie) {
    return { protected: false, defenderIsNewbie: false, reason: null };
  }

  // Fair fights between similarly sized low-point accounts are permitted
  const attackerThreshold = Math.max(0, attackerPoints) * ratio;
  if (attackerPoints > 0 && defenderPoints < attackerThreshold) {
    return {
      protected: true,
      defenderIsNewbie: true,
      reason: 'NEWBIE_PROTECTION_ACTIVE',
    };
  }

  return {
    protected: false,
    defenderIsNewbie: true,
    reason: null,
  };
}

export type AntiBashingConfig = {
  antiBashingEnabled?: boolean;
  enabled?: boolean;
  antiBashingMaxAttacksPerDay?: number;
  maxAttacksPerDay?: number;
};

export type AntiBashingEvaluation = {
  blocked: boolean;
  remaining: number;
  maxPerDay: number;
  recentAttacksCount24h: number;
};

export function evaluateAntiBashing(
  config: AntiBashingConfig,
  recentAttacksCount24h: number
): AntiBashingEvaluation {
  const enabled = config.antiBashingEnabled ?? config.enabled ?? true;
  const maxPerDay = Math.max(
    1,
    Math.floor(config.antiBashingMaxAttacksPerDay ?? config.maxAttacksPerDay ?? 6)
  );
  const count = Math.max(0, Math.floor(recentAttacksCount24h));

  if (!enabled) {
    return {
      blocked: false,
      remaining: Number.POSITIVE_INFINITY,
      maxPerDay,
      recentAttacksCount24h: count,
    };
  }

  return {
    blocked: count >= maxPerDay,
    remaining: Math.max(0, maxPerDay - count),
    maxPerDay,
    recentAttacksCount24h: count,
  };
}

export type PlayerPointsInput = {
  buildings?: Array<{ type: string; level: number }>;
  techs?: Partial<Record<TechId, number>> | Array<{ techId: string; level: number }>;
  devotions?:
    | Partial<Record<DevotionId, number>>
    | Array<{ devotionId: string; level: number }>;
  units?: ArmyComposition;
  defenses?: DefenseComposition;
};

export type PlayerPointsResult = {
  total: number;
  breakdown: {
    buildings: number;
    research: number;
    devotions: number;
    army: number;
    defense: number;
  };
};

export function computePlayerPoints(data: PlayerPointsInput): PlayerPointsResult {
  let buildingCost = 0;
  for (const b of data.buildings ?? []) {
    if (!(b.type in BUILDING_REGISTRY) || b.level <= 0) continue;
    const type = b.type as BuildingId;
    for (let lvl = 1; lvl <= Math.floor(b.level); lvl++) {
      const c = getUpgradeCost(type, lvl);
      buildingCost += c.wood + c.stone + c.grain + c.gold;
    }
  }

  let techCost = 0;
  if (Array.isArray(data.techs)) {
    for (const t of data.techs) {
      if (!(t.techId in TECH_REGISTRY) || t.level <= 0) continue;
      const id = t.techId as TechId;
      for (let lvl = 1; lvl <= Math.floor(t.level); lvl++) {
        const c = getTechCost(id, lvl);
        techCost += c.wood + c.stone + c.grain + c.gold;
      }
    }
  } else if (data.techs) {
    for (const [rawId, rawLevel] of Object.entries(data.techs)) {
      const level = Math.floor(rawLevel ?? 0);
      if (!(rawId in TECH_REGISTRY) || level <= 0) continue;
      const id = rawId as TechId;
      for (let lvl = 1; lvl <= level; lvl++) {
        const c = getTechCost(id, lvl);
        techCost += c.wood + c.stone + c.grain + c.gold;
      }
    }
  }

  let devotionCost = 0;
  if (Array.isArray(data.devotions)) {
    for (const d of data.devotions) {
      if (!(d.devotionId in DEVOTION_REGISTRY) || d.level <= 0) continue;
      const id = d.devotionId as DevotionId;
      for (let lvl = 1; lvl <= Math.floor(d.level); lvl++) {
        devotionCost += getDevotionFaithCost(id, lvl) * 2;
      }
    }
  } else if (data.devotions) {
    for (const [rawId, rawLevel] of Object.entries(data.devotions)) {
      const level = Math.floor(rawLevel ?? 0);
      if (!(rawId in DEVOTION_REGISTRY) || level <= 0) continue;
      const id = rawId as DevotionId;
      for (let lvl = 1; lvl <= level; lvl++) {
        devotionCost += getDevotionFaithCost(id, lvl) * 2;
      }
    }
  }

  let armyCost = 0;
  for (const [rawId, rawCount] of Object.entries(data.units ?? {})) {
    const count = Math.floor(rawCount ?? 0);
    if (!(rawId in UNIT_REGISTRY) || count <= 0) continue;
    const u = UNIT_REGISTRY[rawId as UnitId];
    armyCost +=
      (u.cost.wood +
        u.cost.stone +
        u.cost.grain +
        u.cost.gold +
        u.cost.faith * 2 +
        u.cost.relics * 200) *
      count;
  }

  let defenseCost = 0;
  for (const [rawId, rawCount] of Object.entries(data.defenses ?? {})) {
    const count = Math.floor(rawCount ?? 0);
    if (!(rawId in DEFENSE_REGISTRY) || count <= 0) continue;
    const d = DEFENSE_REGISTRY[rawId as DefenseId];
    defenseCost +=
      (d.cost.wood +
        d.cost.stone +
        d.cost.grain +
        d.cost.gold +
        d.cost.faith * 2) *
      count;
  }

  const breakdown = {
    buildings: Math.floor(buildingCost / 100),
    research: Math.floor(techCost / 100),
    devotions: Math.floor(devotionCost / 100),
    army: Math.floor(armyCost / 100),
    defense: Math.floor(defenseCost / 100),
  };

  return {
    total:
      breakdown.buildings +
      breakdown.research +
      breakdown.devotions +
      breakdown.army +
      breakdown.defense,
    breakdown,
  };
}
