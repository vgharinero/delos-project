import { describe, expect, it } from 'vitest';
import {
  canCreateThreadInCategory,
  canEditForumPost,
  canReplyToThread,
  canViewForumCategory,
  prepareForumPostContent,
} from '../forum';
import {
  computeTitanAttack,
  computeTitanRewardDistribution,
  resolveTitanLifecycleStatus,
} from '../titans';

describe('forum pure rules & sanitization', () => {
  it('enforces ANNOUNCEMENTS admin-only posting and replying', () => {
    expect(
      canCreateThreadInCategory({
        category: 'ANNOUNCEMENTS',
        userRole: 'PLAYER',
        userAllianceId: null,
      }).ok
    ).toBe(false);

    expect(
      canCreateThreadInCategory({
        category: 'ANNOUNCEMENTS',
        userRole: 'ADMIN',
        userAllianceId: null,
      }).ok
    ).toBe(true);

    expect(
      canReplyToThread({
        category: 'ANNOUNCEMENTS',
        userRole: 'PLAYER',
        userAllianceId: null,
        threadAllianceId: null,
        locked: false,
        hidden: false,
      }).ok
    ).toBe(false);
  });

  it('enforces ALLIANCE_PRIVATE membership isolation', () => {
    expect(
      canViewForumCategory({
        category: 'ALLIANCE_PRIVATE',
        userRole: 'PLAYER',
        userAllianceId: null,
        threadAllianceId: 'ally-1',
      })
    ).toBe(false);

    expect(
      canViewForumCategory({
        category: 'ALLIANCE_PRIVATE',
        userRole: 'PLAYER',
        userAllianceId: 'ally-2',
        threadAllianceId: 'ally-1',
      })
    ).toBe(false);

    expect(
      canViewForumCategory({
        category: 'ALLIANCE_PRIVATE',
        userRole: 'PLAYER',
        userAllianceId: 'ally-1',
        threadAllianceId: 'ally-1',
      })
    ).toBe(true);

    expect(
      canCreateThreadInCategory({
        category: 'ALLIANCE_PRIVATE',
        userRole: 'PLAYER',
        userAllianceId: 'ally-1',
        requestedAllianceId: 'ally-2',
      }).ok
    ).toBe(false);
  });

  it('locks replies and edits properly while preserving admin moderation override', () => {
    expect(
      canReplyToThread({
        category: 'TAVERN',
        userRole: 'PLAYER',
        userAllianceId: null,
        threadAllianceId: null,
        locked: true,
        hidden: false,
      }).ok
    ).toBe(false);

    expect(
      canEditForumPost({
        authorUserId: 'u1',
        viewerUserId: 'u1',
        userRole: 'PLAYER',
        postHidden: false,
        threadLocked: true,
      })
    ).toBe(false);

    expect(
      canEditForumPost({
        authorUserId: 'u1',
        viewerUserId: 'admin',
        userRole: 'ADMIN',
        postHidden: true,
        threadLocked: true,
      })
    ).toBe(true);
  });

  it('sanitizes XSS payloads and extracts Delos embeds safely', () => {
    const raw = `
# Battle Chronicle
<script>alert('xss')</script>
<img src="x" onerror="alert(1)" />
[Bad](javascript:alert(1))
Victory in [[coord:1:02:5,6]]! See [[report:rep_123]] and [[espionage:esp_456]].
    `;
    const prepared = prepareForumPostContent(raw);
    expect(prepared.bodyMd).not.toContain('<script');
    expect(prepared.bodyMd).not.toContain('alert(');
    expect(prepared.bodyMd).not.toContain('onerror=');
    expect(prepared.bodyMd).not.toContain('javascript:');
    expect(prepared.embeds).toEqual({
      reports: ['rep_123'],
      espionage: ['esp_456'],
      coords: ['1:02:5,6'],
    });
  });
});

describe('world titans pure engine', () => {
  it('applies lazy lifecycle transitions deterministically', () => {
    const startsAt = new Date('2026-09-01T12:00:00Z');
    const endsAt = new Date('2026-09-02T12:00:00Z');

    expect(
      resolveTitanLifecycleStatus(
        { status: 'ANNOUNCED', currentHp: 10000, startsAt, endsAt },
        new Date('2026-09-01T11:59:59Z')
      )
    ).toBe('ANNOUNCED');

    expect(
      resolveTitanLifecycleStatus(
        { status: 'ANNOUNCED', currentHp: 10000, startsAt, endsAt },
        new Date('2026-09-01T12:00:00Z')
      )
    ).toBe('ACTIVE');

    expect(
      resolveTitanLifecycleStatus(
        { status: 'ACTIVE', currentHp: 0, startsAt, endsAt },
        new Date('2026-09-01T13:00:00Z')
      )
    ).toBe('DEFEATED');

    expect(
      resolveTitanLifecycleStatus(
        { status: 'ACTIVE', currentHp: 500, startsAt, endsAt },
        new Date('2026-09-02T12:00:00Z')
      )
    ).toBe('EXPIRED');
  });

  it('scales Titan damage with Era IV and TITAN_SLAYER_RITES devotion', () => {
    const baseStrike = computeTitanAttack({
      titanKey: 'kronos',
      titanCurrentHp: 25000,
      units: { HOPLITE: 40, CATAPULT: 5 },
      era: 2,
      modifierContext: {},
      seed: 'titan-dmg-seed',
    });

    const era4NoRites = computeTitanAttack({
      titanKey: 'kronos',
      titanCurrentHp: 25000,
      units: { HOPLITE: 40, CATAPULT: 5 },
      era: 4,
      modifierContext: {},
      seed: 'titan-dmg-seed',
    });

    const era4WithRites = computeTitanAttack({
      titanKey: 'kronos',
      titanCurrentHp: 25000,
      units: { HOPLITE: 40, CATAPULT: 5 },
      era: 4,
      modifierContext: { devotionLevels: { TITAN_SLAYER_RITES: 3 } },
      seed: 'titan-dmg-seed',
    });

    expect(era4NoRites.damageDealt).toBeGreaterThan(baseStrike.damageDealt * 2);
    expect(era4WithRites.titanDamageMultiplier).toBeCloseTo(1.45, 4);
    expect(era4WithRites.damageDealt).toBeGreaterThan(era4NoRites.damageDealt * 1.4);
  });

  it('applies TITAN_SLAYER_RITES titan_relic_loot bonus and awards slayer title to top contributor only', () => {
    const payouts = computeTitanRewardDistribution({
      titanKey: 'kronos',
      status: 'DEFEATED',
      participants: [
        {
          userId: 'top',
          damage: 6000,
          modifierContext: { devotionLevels: { TITAN_SLAYER_RITES: 4 } },
        },
        {
          userId: 'second',
          damage: 4000,
          modifierContext: {},
        },
      ],
    });

    expect(payouts).toHaveLength(2);
    expect(payouts[0].userId).toBe('top');
    expect(payouts[0].titleUnlocked).toBe('title_slayer_of_kronos');
    expect(payouts[1].titleUnlocked).toBeNull();
    // 20 * 0.6 * 1.48 = 17.76 -> 18 vs 20 * 0.4 * 1 = 8
    expect(payouts[0].relicsAwarded).toBeGreaterThan(payouts[1].relicsAwarded * 2);
  });
});
