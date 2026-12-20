import { evaluateModifiers, type ModifierEntry } from './modifiers';
import type { BuildingLevelMap } from './engine';
import {
  DEVOTION_REGISTRY,
  DIVINE_POWER_REGISTRY,
  MAJOR_GOD_REGISTRY,
  TECH_REGISTRY,
  getEraByNumber,
  type CoreResourceKey,
  type DevotionId,
  type DivinePowerId,
  type EraNumber,
  type MajorGodId,
  type MinorGodId,
} from './registries';
import type { TechId } from './registries/techs';

export const MAX_SCIENCE_QUEUE_ITEMS = 1;
export const MAX_DEVOTION_QUEUE_ITEMS = 1;
export const RESEARCH_CANCEL_REFUND_RATIO = 0.8;

export type MinorGodEra = 2 | 3 | 4;
export type MinorGodChoiceMap = Partial<Record<MinorGodEra, MinorGodId>>;
export type TechLevelMap = Partial<Record<TechId, number>>;
export type DevotionLevelMap = Partial<Record<DevotionId, number>>;

export type ProgressionValidationErrorCode =
  | 'MAX_ERA_REACHED'
  | 'BUILDING_REQUIREMENT_NOT_MET'
  | 'INSUFFICIENT_RESOURCES'
  | 'MINOR_GOD_CHOICE_REQUIRED'
  | 'INVALID_MINOR_GOD_CHOICE'
  | 'MINOR_GOD_ALREADY_CHOSEN'
  | 'QUEUE_FULL'
  | 'MAX_LEVEL_REACHED'
  | 'ERA_REQUIREMENT_NOT_MET'
  | 'ACADEMY_REQUIREMENT_NOT_MET'
  | 'TEMPLE_REQUIREMENT_NOT_MET'
  | 'PREREQUISITE_NOT_MET'
  | 'INSUFFICIENT_FAITH'
  | 'MINOR_GOD_NOT_OWNED'
  | 'TARGET_SYSTEM_NOT_AVAILABLE'
  | 'ON_COOLDOWN'
  | 'ALREADY_ACTIVE';

export function isMinorGodEra(era: EraNumber): era is MinorGodEra {
  return era === 2 || era === 3 || era === 4;
}

export function getAllowedMinorGodsForEra(
  majorGod: MajorGodId,
  era: MinorGodEra
): readonly [MinorGodId, MinorGodId] {
  return MAJOR_GOD_REGISTRY[majorGod].minorGodChoices[era];
}

export function isValidMinorGodChoice(
  majorGod: MajorGodId,
  era: MinorGodEra,
  minorGodId: MinorGodId
): boolean {
  const allowed = getAllowedMinorGodsForEra(majorGod, era);
  return allowed[0] === minorGodId || allowed[1] === minorGodId;
}

export type PantheonBuild = {
  majorGod: MajorGodId;
  minorGods: Record<MinorGodEra, MinorGodId>;
};

export function getAllValidPantheonBuilds(majorGod?: MajorGodId): PantheonBuild[] {
  const majors: MajorGodId[] = majorGod
    ? [majorGod]
    : (Object.keys(MAJOR_GOD_REGISTRY) as MajorGodId[]);
  const builds: PantheonBuild[] = [];

  for (const major of majors) {
    const e2 = getAllowedMinorGodsForEra(major, 2);
    const e3 = getAllowedMinorGodsForEra(major, 3);
    const e4 = getAllowedMinorGodsForEra(major, 4);
    for (const g2 of e2) {
      for (const g3 of e3) {
        for (const g4 of e4) {
          builds.push({
            majorGod: major,
            minorGods: { 2: g2, 3: g3, 4: g4 },
          });
        }
      }
    }
  }

  return builds;
}

export type MinorGodSelectionValidation =
  | {
      ok: true;
      needsChoice: boolean;
      chosenMinorGodId: MinorGodId | null;
      allowedMinorGods: readonly [MinorGodId, MinorGodId];
    }
  | {
      ok: false;
      needsChoice: boolean;
      allowedMinorGods: readonly [MinorGodId, MinorGodId];
      errorCode:
        | 'MINOR_GOD_CHOICE_REQUIRED'
        | 'INVALID_MINOR_GOD_CHOICE'
        | 'MINOR_GOD_ALREADY_CHOSEN';
      errorMessage: string;
    };

export function validateMinorGodSelection(params: {
  majorGod: MajorGodId;
  targetEra: MinorGodEra;
  existingMinorGods: MinorGodChoiceMap;
  requestedMinorGodId?: MinorGodId | null;
}): MinorGodSelectionValidation {
  const { majorGod, targetEra, existingMinorGods, requestedMinorGodId } = params;
  const allowedMinorGods = getAllowedMinorGodsForEra(majorGod, targetEra);
  const existingChoice = existingMinorGods[targetEra];

  if (existingChoice) {
    // Minor god choice is immutable per (account, era)
    if (requestedMinorGodId && requestedMinorGodId !== existingChoice) {
      return {
        ok: false,
        needsChoice: false,
        allowedMinorGods,
        errorCode: 'MINOR_GOD_ALREADY_CHOSEN',
        errorMessage: `Minor god for Era ${targetEra} is already locked to ${existingChoice}`,
      };
    }
    return {
      ok: true,
      needsChoice: false,
      chosenMinorGodId: existingChoice,
      allowedMinorGods,
    };
  }

  if (!requestedMinorGodId) {
    return {
      ok: false,
      needsChoice: true,
      allowedMinorGods,
      errorCode: 'MINOR_GOD_CHOICE_REQUIRED',
      errorMessage: `Choosing a minor god is required the first time your account reaches Era ${targetEra}`,
    };
  }

  if (!isValidMinorGodChoice(majorGod, targetEra, requestedMinorGodId)) {
    return {
      ok: false,
      needsChoice: true,
      allowedMinorGods,
      errorCode: 'INVALID_MINOR_GOD_CHOICE',
      errorMessage: `${requestedMinorGodId} is not a valid Era ${targetEra} choice for ${majorGod}`,
    };
  }

  return {
    ok: true,
    needsChoice: true,
    chosenMinorGodId: requestedMinorGodId,
    allowedMinorGods,
  };
}

export function getNextEra(currentEra: EraNumber): EraNumber | null {
  if (currentEra >= 4) return null;
  return (currentEra + 1) as EraNumber;
}

export function getEraAscendDurationSeconds(
  targetEra: EraNumber,
  buildSpeed: number
): number {
  const def = getEraByNumber(targetEra);
  if (def.ascendDurationSeconds <= 0) return 0;
  const speed = Math.max(0.1, buildSpeed);
  return Math.max(5, Math.round(def.ascendDurationSeconds / speed));
}

export type EraAscensionRequirements = {
  agoraLevel: number;
  academyLevel: number;
  templeLevel: number;
  cost: Record<CoreResourceKey, number>;
};

export type EraAscensionEvaluation = {
  canAscend: boolean;
  currentEra: EraNumber;
  nextEra: EraNumber | null;
  requirements: EraAscensionRequirements | null;
  missingRequirements: string[];
  needsMinorGodChoice: boolean;
  allowedMinorGods: readonly [MinorGodId, MinorGodId] | null;
  chosenMinorGodId: MinorGodId | null;
  durationSeconds: number;
  errorCode: ProgressionValidationErrorCode | null;
  errorMessage: string | null;
};

export function evaluateEraAscension(params: {
  currentEra: EraNumber;
  levels: BuildingLevelMap;
  resources: Record<CoreResourceKey, number>;
  majorGod: MajorGodId;
  existingMinorGods: MinorGodChoiceMap;
  buildSpeed: number;
  requestedMinorGodId?: MinorGodId | null;
  validateChoice?: boolean;
}): EraAscensionEvaluation {
  const {
    currentEra,
    levels,
    resources,
    majorGod,
    existingMinorGods,
    buildSpeed,
    requestedMinorGodId,
    validateChoice = false,
  } = params;

  const nextEra = getNextEra(currentEra);
  if (!nextEra) {
    return {
      canAscend: false,
      currentEra,
      nextEra: null,
      requirements: null,
      missingRequirements: [],
      needsMinorGodChoice: false,
      allowedMinorGods: null,
      chosenMinorGodId: null,
      durationSeconds: 0,
      errorCode: 'MAX_ERA_REACHED',
      errorMessage: 'Polis has already reached Era IV',
    };
  }

  const nextEraDef = getEraByNumber(nextEra);
  const requirements: EraAscensionRequirements = {
    agoraLevel: nextEraDef.requirements.agoraLevel,
    academyLevel: nextEraDef.requirements.academyLevel,
    templeLevel: nextEraDef.requirements.templeLevel,
    cost: { ...nextEraDef.requirements.cost },
  };
  const durationSeconds = getEraAscendDurationSeconds(nextEra, buildSpeed);

  const missingRequirements: string[] = [];
  let errorCode: ProgressionValidationErrorCode | null = null;
  let errorMessage: string | null = null;

  const agoraLevel = levels.AGORA ?? 0;
  const academyLevel = levels.ACADEMY ?? 0;
  const templeLevel = levels.TEMPLE ?? 0;

  if (agoraLevel < requirements.agoraLevel) {
    missingRequirements.push(`AGORA:${requirements.agoraLevel}`);
  }
  if (academyLevel < requirements.academyLevel) {
    missingRequirements.push(`ACADEMY:${requirements.academyLevel}`);
  }
  if (templeLevel < requirements.templeLevel) {
    missingRequirements.push(`TEMPLE:${requirements.templeLevel}`);
  }

  if (missingRequirements.length > 0) {
    errorCode = 'BUILDING_REQUIREMENT_NOT_MET';
    errorMessage = `Missing building requirements: ${missingRequirements.join(', ')}`;
  }

  const costKeys: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];
  const affordable = costKeys.every((k) => resources[k] >= requirements.cost[k]);
  if (!affordable) {
    missingRequirements.push('RESOURCES');
    if (!errorCode) {
      errorCode = 'INSUFFICIENT_RESOURCES';
      errorMessage = 'Insufficient resources to ascend era';
    }
  }

  let needsMinorGodChoice = false;
  let allowedMinorGods: readonly [MinorGodId, MinorGodId] | null = null;
  let chosenMinorGodId: MinorGodId | null = null;

  if (isMinorGodEra(nextEra)) {
    allowedMinorGods = getAllowedMinorGodsForEra(majorGod, nextEra);
    needsMinorGodChoice = !existingMinorGods[nextEra];
    chosenMinorGodId = existingMinorGods[nextEra] ?? null;

    if (validateChoice) {
      const choiceResult = validateMinorGodSelection({
        majorGod,
        targetEra: nextEra,
        existingMinorGods,
        requestedMinorGodId,
      });
      if (!choiceResult.ok) {
        if (!errorCode) {
          errorCode = choiceResult.errorCode;
          errorMessage = choiceResult.errorMessage;
        }
        missingRequirements.push(choiceResult.errorCode);
      } else {
        chosenMinorGodId = choiceResult.chosenMinorGodId;
      }
    }
  }

  return {
    canAscend: errorCode === null,
    currentEra,
    nextEra,
    requirements,
    missingRequirements,
    needsMinorGodChoice,
    allowedMinorGods,
    chosenMinorGodId,
    durationSeconds,
    errorCode,
    errorMessage,
  };
}

// === Science (Tech) ===

export function getTechCost(
  techId: TechId,
  targetLevel: number
): Record<CoreResourceKey, number> {
  const def = TECH_REGISTRY[techId];
  const exponent = Math.max(0, targetLevel - 1);
  return {
    wood: Math.floor(def.baseCost.wood * Math.pow(def.costFactor, exponent)),
    stone: Math.floor(def.baseCost.stone * Math.pow(def.costFactor, exponent)),
    grain: Math.floor(def.baseCost.grain * Math.pow(def.costFactor, exponent)),
    gold: Math.floor(def.baseCost.gold * Math.pow(def.costFactor, exponent)),
  };
}

export function getTechCancelRefund(
  techId: TechId,
  targetLevel: number
): Record<CoreResourceKey, number> {
  const cost = getTechCost(techId, targetLevel);
  return {
    wood: Math.floor(cost.wood * RESEARCH_CANCEL_REFUND_RATIO),
    stone: Math.floor(cost.stone * RESEARCH_CANCEL_REFUND_RATIO),
    grain: Math.floor(cost.grain * RESEARCH_CANCEL_REFUND_RATIO),
    gold: Math.floor(cost.gold * RESEARCH_CANCEL_REFUND_RATIO),
  };
}

export function getTechDurationSeconds(
  techId: TechId,
  targetLevel: number,
  academyLevel: number,
  buildSpeed: number,
  modifiers: ModifierEntry[] = []
): number {
  const def = TECH_REGISTRY[techId];
  const exponent = Math.max(0, targetLevel - 1);
  const rawSeconds = def.baseTimeSeconds * Math.pow(def.timeFactor, exponent);
  const academyFactor = Math.max(0.5, 1 - Math.max(0, academyLevel - 1) * 0.04);
  const speed = Math.max(0.1, buildSpeed);

  const result = evaluateModifiers({
    target: 'research_time',
    base: rawSeconds,
    modifiers: [
      ...modifiers,
      {
        source: 'era',
        sourceId: 'academy_research_speed',
        target: 'research_time',
        operation: 'mul',
        value: academyFactor,
      },
      {
        source: 'server_config',
        sourceId: 'server_build_speed',
        target: 'research_time',
        operation: 'mul',
        value: 1 / speed,
      },
    ],
    clamp: { min: 5 },
  });

  return Math.max(5, Math.round(result.final));
}

export type StartTechResearchCheck =
  | {
      ok: true;
      targetLevel: number;
      cost: Record<CoreResourceKey, number>;
    }
  | {
      ok: false;
      targetLevel: number;
      cost: Record<CoreResourceKey, number>;
      errorCode: ProgressionValidationErrorCode;
      errorMessage: string;
    };

export function canStartTechResearch(params: {
  techId: TechId;
  currentTechLevels: TechLevelMap;
  polisEra: EraNumber;
  academyLevel: number;
  resources: Record<CoreResourceKey, number>;
  activeScienceQueueCount: number;
}): StartTechResearchCheck {
  const {
    techId,
    currentTechLevels,
    polisEra,
    academyLevel,
    resources,
    activeScienceQueueCount,
  } = params;
  const def = TECH_REGISTRY[techId];
  const currentLevel = currentTechLevels[techId] ?? 0;
  const targetLevel = currentLevel + 1;
  const cost = getTechCost(techId, targetLevel);

  if (activeScienceQueueCount >= MAX_SCIENCE_QUEUE_ITEMS) {
    return {
      ok: false,
      targetLevel,
      cost,
      errorCode: 'QUEUE_FULL',
      errorMessage: 'Science research queue is full',
    };
  }
  if (targetLevel > def.maxLevel) {
    return {
      ok: false,
      targetLevel,
      cost,
      errorCode: 'MAX_LEVEL_REACHED',
      errorMessage: `${techId} is already at max level`,
    };
  }
  if (polisEra < def.minEra) {
    return {
      ok: false,
      targetLevel,
      cost,
      errorCode: 'ERA_REQUIREMENT_NOT_MET',
      errorMessage: `Requires Era ${def.minEra}`,
    };
  }
  if (academyLevel < def.requiredAcademyLevel) {
    return {
      ok: false,
      targetLevel,
      cost,
      errorCode: 'ACADEMY_REQUIREMENT_NOT_MET',
      errorMessage: `Requires ACADEMY level ${def.requiredAcademyLevel}`,
    };
  }
  for (const prereq of def.prerequisites) {
    if ((currentTechLevels[prereq.techId] ?? 0) < prereq.level) {
      return {
        ok: false,
        targetLevel,
        cost,
        errorCode: 'PREREQUISITE_NOT_MET',
        errorMessage: `Requires ${prereq.techId} level ${prereq.level}`,
      };
    }
  }
  if (
    resources.wood < cost.wood ||
    resources.stone < cost.stone ||
    resources.grain < cost.grain ||
    resources.gold < cost.gold
  ) {
    return {
      ok: false,
      targetLevel,
      cost,
      errorCode: 'INSUFFICIENT_RESOURCES',
      errorMessage: 'Insufficient resources for science research',
    };
  }

  return { ok: true, targetLevel, cost };
}

// === Devotion ===

export function getDevotionFaithCost(
  devotionId: DevotionId,
  targetLevel: number
): number {
  const def = DEVOTION_REGISTRY[devotionId];
  const exponent = Math.max(0, targetLevel - 1);
  return Math.floor(def.baseFaithCost * Math.pow(def.costFactor, exponent));
}

export function getDevotionCancelRefund(
  devotionId: DevotionId,
  targetLevel: number
): number {
  return Math.floor(
    getDevotionFaithCost(devotionId, targetLevel) * RESEARCH_CANCEL_REFUND_RATIO
  );
}

export function getDevotionDurationSeconds(
  devotionId: DevotionId,
  targetLevel: number,
  templeLevel: number,
  buildSpeed: number,
  modifiers: ModifierEntry[] = []
): number {
  const def = DEVOTION_REGISTRY[devotionId];
  const exponent = Math.max(0, targetLevel - 1);
  const rawSeconds = def.baseTimeSeconds * Math.pow(def.timeFactor, exponent);
  const templeFactor = Math.max(0.5, 1 - Math.max(0, templeLevel - 1) * 0.04);
  const speed = Math.max(0.1, buildSpeed);

  const result = evaluateModifiers({
    target: 'research_time',
    base: rawSeconds,
    modifiers: [
      ...modifiers,
      {
        source: 'era',
        sourceId: 'temple_devotion_speed',
        target: 'research_time',
        operation: 'mul',
        value: templeFactor,
      },
      {
        source: 'server_config',
        sourceId: 'server_build_speed',
        target: 'research_time',
        operation: 'mul',
        value: 1 / speed,
      },
    ],
    clamp: { min: 5 },
  });

  return Math.max(5, Math.round(result.final));
}

export type StartDevotionResearchCheck =
  | {
      ok: true;
      targetLevel: number;
      faithCost: number;
    }
  | {
      ok: false;
      targetLevel: number;
      faithCost: number;
      errorCode: ProgressionValidationErrorCode;
      errorMessage: string;
    };

export function canStartDevotionResearch(params: {
  devotionId: DevotionId;
  currentDevotionLevels: DevotionLevelMap;
  polisEra: EraNumber;
  templeLevel: number;
  currentFaith: number;
  activeDevotionQueueCount: number;
}): StartDevotionResearchCheck {
  const {
    devotionId,
    currentDevotionLevels,
    polisEra,
    templeLevel,
    currentFaith,
    activeDevotionQueueCount,
  } = params;
  const def = DEVOTION_REGISTRY[devotionId];
  const currentLevel = currentDevotionLevels[devotionId] ?? 0;
  const targetLevel = currentLevel + 1;
  const faithCost = getDevotionFaithCost(devotionId, targetLevel);

  if (activeDevotionQueueCount >= MAX_DEVOTION_QUEUE_ITEMS) {
    return {
      ok: false,
      targetLevel,
      faithCost,
      errorCode: 'QUEUE_FULL',
      errorMessage: 'Devotion research queue is full',
    };
  }
  if (targetLevel > def.maxLevel) {
    return {
      ok: false,
      targetLevel,
      faithCost,
      errorCode: 'MAX_LEVEL_REACHED',
      errorMessage: `${devotionId} is already at max level`,
    };
  }
  if (polisEra < def.minEra) {
    return {
      ok: false,
      targetLevel,
      faithCost,
      errorCode: 'ERA_REQUIREMENT_NOT_MET',
      errorMessage: `Requires Era ${def.minEra}`,
    };
  }
  if (templeLevel < def.requiredTempleLevel) {
    return {
      ok: false,
      targetLevel,
      faithCost,
      errorCode: 'TEMPLE_REQUIREMENT_NOT_MET',
      errorMessage: `Requires TEMPLE level ${def.requiredTempleLevel}`,
    };
  }
  for (const prereq of def.prerequisites) {
    if ((currentDevotionLevels[prereq.devotionId] ?? 0) < prereq.level) {
      return {
        ok: false,
        targetLevel,
        faithCost,
        errorCode: 'PREREQUISITE_NOT_MET',
        errorMessage: `Requires ${prereq.devotionId} level ${prereq.level}`,
      };
    }
  }
  if (currentFaith < faithCost) {
    return {
      ok: false,
      targetLevel,
      faithCost,
      errorCode: 'INSUFFICIENT_FAITH',
      errorMessage: 'Insufficient faith for devotion rite',
    };
  }

  return { ok: true, targetLevel, faithCost };
}

// === Divine Powers ===

export function isDivinePowerActive(expiresAtMs: number, nowMs: number): boolean {
  return expiresAtMs > nowMs;
}

export function isDivinePowerOnCooldown(
  readyAtMs: number | null | undefined,
  nowMs: number
): boolean {
  return readyAtMs !== null && readyAtMs !== undefined && readyAtMs > nowMs;
}

export type CastDivinePowerCheck =
  | {
      ok: true;
      faithCost: number;
      expiresAtMs: number;
      readyAtMs: number;
    }
  | {
      ok: false;
      faithCost: number;
      errorCode: ProgressionValidationErrorCode;
      errorMessage: string;
    };

export function canCastDivinePower(params: {
  powerId: DivinePowerId;
  ownedMinorGods: MinorGodId[];
  currentFaith: number;
  cooldownReadyAtMs?: number | null;
  nowMs: number;
  alreadyActiveOnPolis: boolean;
}): CastDivinePowerCheck {
  const {
    powerId,
    ownedMinorGods,
    currentFaith,
    cooldownReadyAtMs,
    nowMs,
    alreadyActiveOnPolis,
  } = params;
  const def = DIVINE_POWER_REGISTRY[powerId];

  if (!ownedMinorGods.includes(def.minorGodId)) {
    return {
      ok: false,
      faithCost: def.faithCost,
      errorCode: 'MINOR_GOD_NOT_OWNED',
      errorMessage: `Requires minor god ${def.minorGodId}`,
    };
  }
  if (def.effectMode !== 'polis_buff') {
    return {
      ok: false,
      faithCost: def.faithCost,
      errorCode: 'TARGET_SYSTEM_NOT_AVAILABLE',
      errorMessage: `${powerId} requires the combat/map target system`,
    };
  }
  if (isDivinePowerOnCooldown(cooldownReadyAtMs, nowMs)) {
    return {
      ok: false,
      faithCost: def.faithCost,
      errorCode: 'ON_COOLDOWN',
      errorMessage: `${powerId} is on cooldown`,
    };
  }
  if (alreadyActiveOnPolis) {
    return {
      ok: false,
      faithCost: def.faithCost,
      errorCode: 'ALREADY_ACTIVE',
      errorMessage: `${powerId} is already active on this polis`,
    };
  }
  if (currentFaith < def.faithCost) {
    return {
      ok: false,
      faithCost: def.faithCost,
      errorCode: 'INSUFFICIENT_FAITH',
      errorMessage: 'Insufficient faith to cast divine power',
    };
  }

  return {
    ok: true,
    faithCost: def.faithCost,
    expiresAtMs: nowMs + def.durationSeconds * 1000,
    readyAtMs: nowMs + def.cooldownSeconds * 1000,
  };
}
