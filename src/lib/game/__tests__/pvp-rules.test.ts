import { describe, expect, it } from 'vitest';
import {
  computePlayerPoints,
  evaluateAntiBashing,
  evaluateNewbieProtection,
  evaluateNightTruce,
  isAccountNewbieProtected,
  isHourInNightWindow,
} from '../pvp-rules';

describe('pvp-rules: night truce', () => {
  it('handles normal UTC hour window and midnight wrap', () => {
    expect(isHourInNightWindow(3, 0, 7)).toBe(true);
    expect(isHourInNightWindow(0, 0, 7)).toBe(true);
    expect(isHourInNightWindow(7, 0, 7)).toBe(false);
    expect(isHourInNightWindow(12, 0, 7)).toBe(false);

    // Midnight wrap: 23 -> 7
    expect(isHourInNightWindow(23, 23, 7)).toBe(true);
    expect(isHourInNightWindow(0, 23, 7)).toBe(true);
    expect(isHourInNightWindow(6, 23, 7)).toBe(true);
    expect(isHourInNightWindow(7, 23, 7)).toBe(false);
    expect(isHourInNightWindow(22, 23, 7)).toBe(false);

    // Degenerate equal start/end disables window
    expect(isHourInNightWindow(3, 5, 5)).toBe(false);
  });

  it('OFF mode is always inactive and never blocks or buffs', () => {
    const res = evaluateNightTruce(
      { nightTruceMode: 'OFF', nightTruceStartHour: 0, nightTruceEndHour: 7 },
      new Date('2026-07-01T02:00:00.000Z')
    );
    expect(res.active).toBe(false);
    expect(res.blocked).toBe(false);
    expect(res.defenderBonusMultiplier).toBe(1);
  });

  it('DEFENSE_BONUS doubles defender bonus inside window (incl. midnight wrap)', () => {
    const night = evaluateNightTruce(
      { nightTruceMode: 'DEFENSE_BONUS', nightTruceStartHour: 23, nightTruceEndHour: 7 },
      new Date('2026-07-01T23:30:00.000Z'),
      { isPersonalPolis: true }
    );
    expect(night.active).toBe(true);
    expect(night.blocked).toBe(false);
    expect(night.defenderBonusMultiplier).toBe(2);

    const earlyMorning = evaluateNightTruce(
      { nightTruceMode: 'DEFENSE_BONUS', nightTruceStartHour: 23, nightTruceEndHour: 7 },
      new Date('2026-07-02T05:15:00.000Z'),
      { isPersonalPolis: true }
    );
    expect(earlyMorning.active).toBe(true);
    expect(earlyMorning.defenderBonusMultiplier).toBe(2);

    const day = evaluateNightTruce(
      { nightTruceMode: 'DEFENSE_BONUS', nightTruceStartHour: 23, nightTruceEndHour: 7 },
      new Date('2026-07-02T14:00:00.000Z'),
      { isPersonalPolis: true }
    );
    expect(day.active).toBe(false);
    expect(day.defenderBonusMultiplier).toBe(1);
  });

  it('STRICT_BLOCK rejects personal polis arrivals during window only', () => {
    const blockedPolis = evaluateNightTruce(
      { nightTruceMode: 'STRICT_BLOCK', nightTruceStartHour: 23, nightTruceEndHour: 7 },
      new Date('2026-07-01T01:00:00.000Z'),
      { isPersonalPolis: true }
    );
    expect(blockedPolis.active).toBe(true);
    expect(blockedPolis.blocked).toBe(true);

    const allowedShrine = evaluateNightTruce(
      { nightTruceMode: 'STRICT_BLOCK', nightTruceStartHour: 23, nightTruceEndHour: 7 },
      new Date('2026-07-01T01:00:00.000Z'),
      { isPersonalPolis: false }
    );
    expect(allowedShrine.active).toBe(true);
    expect(allowedShrine.blocked).toBe(false);

    const dayPolis = evaluateNightTruce(
      { nightTruceMode: 'STRICT_BLOCK', nightTruceStartHour: 23, nightTruceEndHour: 7 },
      new Date('2026-07-01T10:00:00.000Z'),
      { isPersonalPolis: true }
    );
    expect(dayPolis.active).toBe(false);
    expect(dayPolis.blocked).toBe(false);
  });
});

describe('pvp-rules: newbie protection & anti-bashing', () => {
  const cfg = {
    newbieProtectionEnabled: true,
    newbieProtectionMaxPoints: 500,
    newbieProtectionRatio: 0.2,
  };
  const created = new Date('2026-06-30T00:00:00.000Z');

  it('protects low-point defender from much stronger attacker', () => {
    const res = evaluateNewbieProtection(cfg, 1000, 100, null, created);
    expect(res.protected).toBe(true);
    expect(res.defenderIsNewbie).toBe(true);
    expect(res.reason).toBe('NEWBIE_PROTECTION_ACTIVE');
  });

  it('allows fair fights between similarly sized low-point accounts', () => {
    const res = evaluateNewbieProtection(cfg, 250, 120, null, created);
    expect(res.protected).toBe(false);
    expect(res.defenderIsNewbie).toBe(true);
  });

  it('removes protection permanently once brokenAt is set', () => {
    const res = evaluateNewbieProtection(
      cfg,
      5000,
      100,
      new Date('2026-07-01T00:00:00.000Z'),
      created
    );
    expect(res.protected).toBe(false);
    expect(res.defenderIsNewbie).toBe(false);
    expect(isAccountNewbieProtected(cfg, 100, new Date())).toBe(false);
    expect(isAccountNewbieProtected(cfg, 100, null)).toBe(true);
  });

  it('disables protection above maxPoints or when config disabled', () => {
    expect(evaluateNewbieProtection(cfg, 10000, 500, null, created).protected).toBe(false);
    expect(
      evaluateNewbieProtection(
        { ...cfg, newbieProtectionEnabled: false },
        10000,
        50,
        null,
        created
      ).protected
    ).toBe(false);
  });

  it('enforces 24h anti-bashing cap', () => {
    const bashCfg = { antiBashingEnabled: true, antiBashingMaxAttacksPerDay: 6 };
    expect(evaluateAntiBashing(bashCfg, 0).blocked).toBe(false);
    expect(evaluateAntiBashing(bashCfg, 5).blocked).toBe(false);
    expect(evaluateAntiBashing(bashCfg, 5).remaining).toBe(1);
    expect(evaluateAntiBashing(bashCfg, 6).blocked).toBe(true);
    expect(evaluateAntiBashing(bashCfg, 6).remaining).toBe(0);
    expect(
      evaluateAntiBashing({ ...bashCfg, antiBashingEnabled: false }, 20).blocked
    ).toBe(false);
  });
});

describe('pvp-rules: computePlayerPoints', () => {
  it('sums points deterministically across buildings, tech, devotions, units, defenses', () => {
    const res = computePlayerPoints({
      buildings: [
        { type: 'AGORA', level: 3 },
        { type: 'BARRACKS', level: 2 },
      ],
      techs: { ESPIONAGE: 2, BRONZE_METALLURGY: 1 },
      devotions: { TEMPLE_MYSTERIES: 1 },
      units: { HOPLITE: 10, TRIREME: 2 },
      defenses: { WATCHTOWER: 3 },
    });

    expect(res.breakdown.buildings).toBeGreaterThan(0);
    expect(res.breakdown.research).toBeGreaterThan(0);
    expect(res.breakdown.devotions).toBeGreaterThan(0);
    expect(res.breakdown.army).toBeGreaterThan(0);
    expect(res.breakdown.defense).toBeGreaterThan(0);
    expect(res.total).toBe(
      res.breakdown.buildings +
        res.breakdown.research +
        res.breakdown.devotions +
        res.breakdown.army +
        res.breakdown.defense
    );
  });
});
