import { describe, expect, it } from 'vitest';
import {
  collectModifiersForContext,
  evaluateModifiers,
  getModifierSourceRank,
  type ModifierEntry,
} from '../modifiers';

describe('composable modifier pipeline', () => {
  it('applies base -> additive -> multiplicative -> clamp in strict source order', () => {
    const unsorted: ModifierEntry[] = [
      {
        source: 'server_config',
        sourceId: 'speed',
        target: 'wood_production',
        operation: 'mul',
        value: 2,
      },
      {
        source: 'major_god',
        sourceId: 'POSEIDON',
        target: 'wood_production',
        operation: 'mul',
        value: 1.25,
      },
      {
        source: 'tech',
        sourceId: 'logging',
        target: 'wood_production',
        operation: 'add',
        value: 10,
      },
      {
        source: 'realm',
        sourceId: 'ATLANTIS',
        target: 'wood_production',
        operation: 'add',
        value: 5,
      },
      // Unrelated target must be ignored
      {
        source: 'major_god',
        sourceId: 'ZEUS',
        target: 'gold_production',
        operation: 'mul',
        value: 99,
      },
    ];

    const result = evaluateModifiers({
      target: 'wood_production',
      base: 100,
      modifiers: unsorted,
    });

    // Additive first (realm rank 2 < tech rank 4): 100 + 5 + 10 = 115
    expect(result.afterAdditive).toBe(115);
    // Multiplicative next (major_god rank 0 < server_config rank 11): 115 * 1.25 * 2 = 287.5
    expect(result.afterMultiplicative).toBeCloseTo(287.5, 4);
    expect(result.final).toBeCloseTo(287.5, 4);
    expect(result.wasClamped).toBe(false);

    expect(result.breakdown.map((b) => [b.source, b.sourceId, b.operation])).toEqual([
      ['realm', 'ATLANTIS', 'add'],
      ['tech', 'logging', 'add'],
      ['major_god', 'POSEIDON', 'mul'],
      ['server_config', 'speed', 'mul'],
    ]);
    expect(result.breakdown[0].delta).toBe(5);
    expect(result.breakdown[0].afterValue).toBe(105);
    expect(result.breakdown[3].afterValue).toBeCloseTo(287.5, 4);
  });

  it('skips no-op modifiers in breakdown and clamps cleanly', () => {
    const result = evaluateModifiers({
      target: 'warehouse_protection_ratio',
      base: 0.18,
      modifiers: [
        {
          source: 'minor_god',
          sourceId: 'noop_add',
          target: 'warehouse_protection_ratio',
          operation: 'add',
          value: 0,
        },
        {
          source: 'tech',
          sourceId: 'noop_mul',
          target: 'warehouse_protection_ratio',
          operation: 'mul',
          value: 1,
        },
        {
          source: 'divine_power',
          sourceId: 'vault_blessing',
          target: 'warehouse_protection_ratio',
          operation: 'add',
          value: 0.5,
        },
      ],
      clamp: { min: 0, max: 0.5 },
    });

    expect(result.breakdown).toHaveLength(1);
    expect(result.afterAdditive).toBeCloseTo(0.68, 4);
    expect(result.final).toBe(0.5);
    expect(result.wasClamped).toBe(true);
  });

  it('collects modifiers from major god, minor gods, and realm in canonical order', () => {
    expect(getModifierSourceRank('major_god')).toBeLessThan(
      getModifierSourceRank('minor_god')
    );
    expect(getModifierSourceRank('minor_god')).toBeLessThan(
      getModifierSourceRank('realm')
    );
    expect(getModifierSourceRank('doctrine')).toBeLessThan(
      getModifierSourceRank('server_config')
    );

    const entries = collectModifiersForContext({
      majorGod: 'DEMETER',
      minorGods: ['PERSEPHONE'],
      realm: 'ELYSIAN_FIELDS',
    });

    const grain = evaluateModifiers({
      target: 'grain_production',
      base: 100,
      modifiers: entries,
    });

    // DEMETER (1.30) * PERSEPHONE (1.12) * ELYSIAN_FIELDS (1.08)
    expect(grain.final).toBeCloseTo(100 * 1.3 * 1.12 * 1.08, 4);
    expect(grain.breakdown.map((b) => b.source)).toEqual([
      'major_god',
      'minor_god',
      'realm',
    ]);
  });
});
