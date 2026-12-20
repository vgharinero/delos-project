import { describe, expect, it } from 'vitest';
import {
  canAllianceRolePerform,
  canChangeAllianceRole,
  canKickAllianceMember,
  canonicalAlliancePair,
  isFriendlyDiplomacy,
  validateSacJoinEligibility,
} from '../alliances';
import { computePolisEconomy } from '../engine';
import {
  computeTerritoryModifiers,
  doesTerritoryBenefitUser,
  generateRealmTerritories,
  getRealmHegemonAllianceId,
  getRealmHegemons,
} from '../territories';

describe('alliances permissions, diplomacy, and SAC rules', () => {
  it('enforces hierarchical role permission matrix', () => {
    expect(canAllianceRolePerform('FOUNDER', 'disbandAlliance')).toBe(true);
    expect(canAllianceRolePerform('LEADER', 'disbandAlliance')).toBe(false);
    expect(canAllianceRolePerform('LEADER', 'manageDiplomacy')).toBe(true);
    expect(canAllianceRolePerform('OFFICER', 'manageDiplomacy')).toBe(false);
    expect(canAllianceRolePerform('OFFICER', 'createSac')).toBe(true);
    expect(canAllianceRolePerform('OFFICER', 'manageApplications')).toBe(true);
    expect(canAllianceRolePerform('OFFICER', 'setTerritoryDoctrine')).toBe(true);
    expect(canAllianceRolePerform('MEMBER', 'createSac')).toBe(false);
    expect(canAllianceRolePerform('MEMBER', 'manageApplications')).toBe(false);

    expect(canKickAllianceMember('LEADER', 'OFFICER')).toBe(true);
    expect(canKickAllianceMember('OFFICER', 'MEMBER')).toBe(true);
    expect(canKickAllianceMember('OFFICER', 'LEADER')).toBe(false);
    expect(canKickAllianceMember('LEADER', 'FOUNDER')).toBe(false);

    expect(canChangeAllianceRole('FOUNDER', 'MEMBER', 'LEADER')).toBe(true);
    expect(canChangeAllianceRole('LEADER', 'MEMBER', 'OFFICER')).toBe(true);
    expect(canChangeAllianceRole('LEADER', 'MEMBER', 'LEADER')).toBe(false);
    expect(canChangeAllianceRole('LEADER', 'FOUNDER', 'MEMBER')).toBe(false);
  });

  it('orders canonical diplomacy pairs and checks SAC eligibility', () => {
    expect(canonicalAlliancePair('zeta', 'alpha')).toEqual(['alpha', 'zeta']);
    expect(canonicalAlliancePair('alpha', 'zeta')).toEqual(['alpha', 'zeta']);
    expect(() => canonicalAlliancePair('a', 'a')).toThrow();
    expect(isFriendlyDiplomacy('ALLY')).toBe(true);
    expect(isFriendlyDiplomacy('NAP')).toBe(false);
    expect(isFriendlyDiplomacy('WAR')).toBe(false);

    const windowTime = new Date('2026-10-01T12:00:00Z');
    expect(
      validateSacJoinEligibility({
        userAllianceId: 'ally-1',
        sacAllianceId: 'ally-1',
        sacStatus: 'OPEN',
        expectedArrivalAt: new Date('2026-10-01T12:03:00Z'),
        windowArrivesAt: windowTime,
      })
    ).toEqual({ ok: true });

    expect(
      validateSacJoinEligibility({
        userAllianceId: 'ally-2',
        sacAllianceId: 'ally-1',
        diplomacyWithSacAlliance: 'ALLY',
        sacStatus: 'OPEN',
        expectedArrivalAt: new Date('2026-10-01T11:58:00Z'),
        windowArrivesAt: windowTime,
      })
    ).toEqual({ ok: true });

    expect(
      validateSacJoinEligibility({
        userAllianceId: 'enemy-1',
        sacAllianceId: 'ally-1',
        diplomacyWithSacAlliance: 'WAR',
        sacStatus: 'OPEN',
        expectedArrivalAt: windowTime,
        windowArrivesAt: windowTime,
      })
    ).toMatchObject({ ok: false, code: 'SAC_MEMBERSHIP_REQUIRED' });

    expect(
      validateSacJoinEligibility({
        userAllianceId: 'ally-1',
        sacAllianceId: 'ally-1',
        sacStatus: 'OPEN',
        expectedArrivalAt: new Date('2026-10-01T13:00:00Z'),
        windowArrivesAt: windowTime,
      })
    ).toMatchObject({ ok: false, code: 'SAC_WINDOW_MISSED' });
  });
});

describe('territories seeding, modifiers & Realm Hegemon', () => {
  it('deterministically seeds 3–4 SACRED_SHRINE + 1 REALM_BASTION per realm', () => {
    const run1 = generateRealmTerritories('canon-seed-42', 'OLYMPUS');
    const run2 = generateRealmTerritories('canon-seed-42', 'OLYMPUS');
    expect(run1).toEqual(run2);

    const shrines = run1.filter((t) => t.type === 'SACRED_SHRINE');
    const bastions = run1.filter((t) => t.type === 'REALM_BASTION');
    expect(bastions).toHaveLength(1);
    expect(shrines.length).toBeGreaterThanOrEqual(3);
    expect(shrines.length).toBeLessThanOrEqual(5);

    const uniqueCoords = new Set(run1.map((t) => `${t.q},${t.r}`));
    expect(uniqueCoords.size).toBe(run1.length);
  });

  it('applies shrine & bastion modifiers through computePolisEconomy including SHRINE_ATTUNEMENT devotion', () => {
    const shrine = {
      id: 'olympus-shrine-1',
      realm: 'OLYMPUS' as const,
      type: 'SACRED_SHRINE' as const,
      ownerUserId: 'u1',
      ownerAllianceId: 'a1',
      bonusJson: JSON.stringify({ faithProductionMul: 1.2, woodProductionMul: 1.1 }),
    };

    expect(doesTerritoryBenefitUser(shrine, 'u1', null)).toBe(true);
    expect(doesTerritoryBenefitUser(shrine, 'u2', 'a1')).toBe(true);
    expect(doesTerritoryBenefitUser(shrine, 'u3', 'a2')).toBe(false);

    const levels = { AGORA: 1, TEMPLE: 2, LUMBER_MILL: 2, HOUSING: 2, WAREHOUSE: 2 };
    const baseEcon = computePolisEconomy(levels, 'ZEUS', { resourceSpeed: 1 }, 0);

    const modsNoDev = computeTerritoryModifiers([shrine]);
    expect(modsNoDev.some((m) => m.source === 'shrine')).toBe(true);
    const shrineEcon = computePolisEconomy(levels, 'ZEUS', { resourceSpeed: 1 }, 0, {
      extraModifiers: modsNoDev,
    });
    expect(shrineEcon.ratesPerHour.faith).toBeGreaterThan(baseEcon.ratesPerHour.faith);
    expect(shrineEcon.ratesPerHour.wood).toBeGreaterThan(baseEcon.ratesPerHour.wood);

    const modsWithDev = computeTerritoryModifiers([shrine], {
      devotionLevels: { SHRINE_ATTUNEMENT: 3 },
    });
    const attunedEcon = computePolisEconomy(levels, 'ZEUS', { resourceSpeed: 1 }, 0, {
      devotionLevels: { SHRINE_ATTUNEMENT: 3 },
      extraModifiers: modsWithDev,
    });
    expect(attunedEcon.ratesPerHour.faith).toBeGreaterThan(shrineEcon.ratesPerHour.faith);
  });

  it('determines Realm Hegemon strictly from the alliance holding REALM_BASTION', () => {
    const territories = [
      { realm: 'OLYMPUS' as const, type: 'SACRED_SHRINE' as const, ownerAllianceId: 'a1' },
      { realm: 'OLYMPUS' as const, type: 'REALM_BASTION' as const, ownerAllianceId: 'a2' },
      { realm: 'ATLANTIS' as const, type: 'REALM_BASTION' as const, ownerAllianceId: null },
    ];
    expect(getRealmHegemonAllianceId('OLYMPUS', territories)).toBe('a2');
    expect(getRealmHegemonAllianceId('ATLANTIS', territories)).toBeNull();

    const map = getRealmHegemons(territories);
    expect(map.OLYMPUS).toBe('a2');
    expect(map.TARTARUS).toBeNull();
  });
});
