import {
  MAJOR_GOD_REGISTRY,
  MINOR_GOD_REGISTRY,
  MODIFIER_SOURCE_ORDER,
  REALM_REGISTRY,
  type MajorGodId,
  type MinorGodId,
  type ModifierOperation,
  type ModifierSource,
  type ModifierSpec,
  type ModifierTarget,
  type RealmId,
} from './registries';

export type ModifierEntry = ModifierSpec & {
  source: ModifierSource;
  sourceId: string;
};

export type ModifierClamp = {
  min?: number;
  max?: number;
};

export type ModifierBreakdownItem = {
  source: ModifierSource;
  sourceId: string;
  labelKey?: string;
  operation: ModifierOperation;
  value: number;
  delta: number;
  afterValue: number;
};

export type ModifierPipelineResult = {
  target: ModifierTarget;
  base: number;
  afterAdditive: number;
  afterMultiplicative: number;
  final: number;
  wasClamped: boolean;
  clamp?: ModifierClamp;
  breakdown: ModifierBreakdownItem[];
};

export type ModifierContext = {
  majorGod?: MajorGodId;
  minorGods?: MinorGodId[];
  realm?: RealmId;
  extraModifiers?: ModifierEntry[];
};

export function getModifierSourceRank(source: ModifierSource): number {
  return MODIFIER_SOURCE_ORDER.indexOf(source);
}

export function collectModifiersForContext(ctx: ModifierContext): ModifierEntry[] {
  const entries: ModifierEntry[] = [];

  if (ctx.majorGod) {
    const def = MAJOR_GOD_REGISTRY[ctx.majorGod];
    if (def) {
      for (const spec of def.modifiers) {
        entries.push({
          ...spec,
          source: 'major_god',
          sourceId: def.id,
        });
      }
    }
  }

  if (ctx.minorGods && ctx.minorGods.length > 0) {
    for (const minorId of ctx.minorGods) {
      const def = MINOR_GOD_REGISTRY[minorId];
      if (!def) continue;
      for (const spec of def.modifiers) {
        entries.push({
          ...spec,
          source: 'minor_god',
          sourceId: def.id,
        });
      }
    }
  }

  if (ctx.realm) {
    const def = REALM_REGISTRY[ctx.realm];
    if (def) {
      for (const spec of def.modifiers) {
        entries.push({
          ...spec,
          source: 'realm',
          sourceId: def.id,
        });
      }
    }
  }

  if (ctx.extraModifiers && ctx.extraModifiers.length > 0) {
    entries.push(...ctx.extraModifiers);
  }

  return entries;
}

export function evaluateModifiers(params: {
  target: ModifierTarget;
  base: number;
  modifiers: ModifierEntry[];
  clamp?: ModifierClamp;
}): ModifierPipelineResult {
  const { target, base, modifiers, clamp } = params;

  const matching = modifiers
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry }) => entry.target === target)
    .sort((a, b) => {
      const rankDiff =
        getModifierSourceRank(a.entry.source) -
        getModifierSourceRank(b.entry.source);
      return rankDiff !== 0 ? rankDiff : a.idx - b.idx;
    })
    .map(({ entry }) => entry);

  const additive = matching.filter((entry) => entry.operation === 'add');
  const multiplicative = matching.filter((entry) => entry.operation === 'mul');

  const breakdown: ModifierBreakdownItem[] = [];
  let current = base;

  for (const mod of additive) {
    if (mod.value === 0) continue;
    const next = current + mod.value;
    breakdown.push({
      source: mod.source,
      sourceId: mod.sourceId,
      labelKey: mod.labelKey,
      operation: 'add',
      value: mod.value,
      delta: mod.value,
      afterValue: next,
    });
    current = next;
  }

  const afterAdditive = current;

  for (const mod of multiplicative) {
    if (mod.value === 1) continue;
    const next = current * mod.value;
    breakdown.push({
      source: mod.source,
      sourceId: mod.sourceId,
      labelKey: mod.labelKey,
      operation: 'mul',
      value: mod.value,
      delta: next - current,
      afterValue: next,
    });
    current = next;
  }

  const afterMultiplicative = current;
  let final = afterMultiplicative;

  if (clamp?.min !== undefined && final < clamp.min) {
    final = clamp.min;
  }
  if (clamp?.max !== undefined && final > clamp.max) {
    final = clamp.max;
  }

  return {
    target,
    base,
    afterAdditive,
    afterMultiplicative,
    final,
    wasClamped: final !== afterMultiplicative,
    clamp,
    breakdown,
  };
}
