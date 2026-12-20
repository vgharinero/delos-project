import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { withTransaction, type DelosDatabase } from '@/db';
import {
  alliances,
  serverConfig,
  titanContributions,
  titanRewardsClaimed,
  userCosmetics,
  userDevotions,
  users,
  worldTitans,
} from '@/db/schema';
import { generateRealmGrid } from './map-generator';
import { parseDevotionId, type RealmId } from './registries';
import type { DevotionLevelMap } from './progression';
import {
  computeTitanRewardDistribution,
  resolveTitanLifecycleStatus,
  TITAN_TEMPLATES,
  type TitanKey,
  type TitanStatus,
} from './titans';

export class TitanActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'TitanActionError';
    this.status = status;
    this.code = code;
  }
}

function findDeterministicTitanCoords(
  mapSeed: string,
  realm: RealmId,
  titanKey: TitanKey
): { q: number; r: number } {
  const grid = generateRealmGrid(mapSeed, realm);
  const centerQ = 12;
  const centerR = 9;
  const candidates = [...grid].sort((a, b) => {
    const da = Math.abs(a.q - centerQ) + Math.abs(a.r - centerR);
    const db = Math.abs(b.q - centerQ) + Math.abs(b.r - centerR);
    return da - db || a.q - b.q || a.r - b.r;
  });
  const offset = titanKey === 'kronos' ? 0 : titanKey === 'typhon' ? 1 : 2;
  const land = candidates.filter((t) => t.terrain !== 'DEEP_SEA' && t.terrain !== 'COASTAL_SEA');
  const chosen = land[offset] ?? candidates[offset] ?? { q: centerQ, r: centerR };
  return { q: chosen.q, r: chosen.r };
}

export async function spawnWorldTitan(
  db: DelosDatabase,
  input: {
    titanKey: TitanKey;
    realm?: RealmId;
    q?: number;
    r?: number;
    maxHp?: number;
    startsAt: Date;
    endsAt: Date;
  },
  now: Date = new Date()
) {
  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    throw new TitanActionError(
      400,
      'INVALID_WINDOW',
      'Titan endsAt must be after startsAt'
    );
  }

  const template = TITAN_TEMPLATES[input.titanKey];
  const realm = input.realm ?? template.preferredRealm;
  const maxHp = Math.max(100, Math.floor(input.maxHp ?? template.defaultMaxHp));

  let q = input.q;
  let r = input.r;
  if (q === undefined || r === undefined) {
    const [config] = await db
      .select({ mapSeed: serverConfig.mapSeed })
      .from(serverConfig)
      .where(eq(serverConfig.id, 'default'))
      .limit(1);
    const coords = findDeterministicTitanCoords(
      config?.mapSeed ?? 'delos-default',
      realm,
      input.titanKey
    );
    q = q ?? coords.q;
    r = r ?? coords.r;
  }

  const initialStatus: TitanStatus =
    now.getTime() >= input.endsAt.getTime()
      ? 'EXPIRED'
      : now.getTime() >= input.startsAt.getTime()
        ? 'ACTIVE'
        : 'ANNOUNCED';

  const [created] = await db
    .insert(worldTitans)
    .values({
      id: crypto.randomUUID(),
      titanKey: input.titanKey,
      realm,
      q,
      r,
      maxHp,
      currentHp: maxHp,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      status: initialStatus,
      rewardsDistributedAt: null,
      createdAt: now,
    })
    .returning();

  return formatTitanRow(created);
}

/**
 * Lazy zero-cron Titan lifecycle synchronizer and idempotent atomic reward distributor.
 * Safe to invoke concurrently from GET /api/titans, GET /api/map, and syncUserExpeditions.
 */
export async function syncWorldTitans(
  db: DelosDatabase,
  now: Date = new Date()
): Promise<{ transitioned: number; distributed: number }> {
  const candidates = await db
    .select()
    .from(worldTitans)
    .where(
      inArray(worldTitans.status, ['ANNOUNCED', 'ACTIVE', 'DEFEATED', 'EXPIRED'])
    );

  let transitioned = 0;
  let distributed = 0;

  for (const titan of candidates) {
    const nextStatus = resolveTitanLifecycleStatus(
      {
        status: titan.status,
        currentHp: titan.currentHp,
        startsAt: titan.startsAt,
        endsAt: titan.endsAt,
      },
      now
    );

    if (nextStatus !== titan.status) {
      const updated = await db
        .update(worldTitans)
        .set({ status: nextStatus })
        .where(
          and(eq(worldTitans.id, titan.id), eq(worldTitans.status, titan.status))
        )
        .returning();
      if (updated.length > 0) transitioned += 1;
    }

    const shouldDistribute =
      (nextStatus === 'DEFEATED' || nextStatus === 'EXPIRED') &&
      titan.rewardsDistributedAt === null;

    if (!shouldDistribute) continue;

    const didDistribute = await withTransaction(db, async (tx) => {
      // Atomic single-winner claim guard prevents double reward distribution under concurrency
      const claimed = await tx
        .update(worldTitans)
        .set({
          status: nextStatus,
          rewardsDistributedAt: now,
        })
        .where(
          and(
            eq(worldTitans.id, titan.id),
            isNull(worldTitans.rewardsDistributedAt)
          )
        )
        .returning();

      if (claimed.length === 0) return false;

      const contribRows = await tx
        .select()
        .from(titanContributions)
        .where(eq(titanContributions.titanId, titan.id));

      if (contribRows.length === 0) {
        return true;
      }

      const participantIds = contribRows.map((c) => c.userId);
      const devRows = await tx
        .select()
        .from(userDevotions)
        .where(inArray(userDevotions.userId, participantIds));

      const devotionsByUser = new Map<string, DevotionLevelMap>();
      for (const row of devRows) {
        const id = parseDevotionId(row.devotionId);
        if (!id || row.level <= 0) continue;
        const map = devotionsByUser.get(row.userId) ?? {};
        map[id] = row.level;
        devotionsByUser.set(row.userId, map);
      }

      const payouts = computeTitanRewardDistribution({
        titanKey: titan.titanKey,
        status: nextStatus,
        participants: contribRows.map((c) => ({
          userId: c.userId,
          damage: c.damage,
          modifierContext: {
            devotionLevels: devotionsByUser.get(c.userId) ?? {},
          },
        })),
      });

      for (const payout of payouts) {
        // Second layer of idempotency: unique (titan_id, user_id) insert guard
        const insertedClaim = await tx
          .insert(titanRewardsClaimed)
          .values({
            id: crypto.randomUUID(),
            titanId: titan.id,
            userId: payout.userId,
            relicsAwarded: payout.relicsAwarded,
            ambrosiaAwarded: payout.ambrosiaAwarded,
            titleUnlocked: payout.titleUnlocked,
            claimedAt: now,
          })
          .onConflictDoNothing()
          .returning();

        if (insertedClaim.length === 0) continue;

        await tx
          .update(users)
          .set({
            relics: sql`${users.relics} + ${payout.relicsAwarded}`,
            ambrosia: sql`${users.ambrosia} + ${payout.ambrosiaAwarded}`,
            glory: sql`${users.glory} + ${payout.gloryAwarded}`,
          })
          .where(eq(users.id, payout.userId));

        if (payout.titleUnlocked) {
          await tx
            .insert(userCosmetics)
            .values({
              id: crypto.randomUUID(),
              userId: payout.userId,
              cosmeticId: payout.titleUnlocked,
              unlockedAt: now,
            })
            .onConflictDoNothing();
        }
      }

      return true;
    });

    if (didDistribute) distributed += 1;
  }

  return { transitioned, distributed };
}

function formatTitanRow(row: typeof worldTitans.$inferSelect) {
  const template = TITAN_TEMPLATES[row.titanKey];
  return {
    id: row.id,
    titanKey: row.titanKey,
    nameKey: template?.nameKey ?? `titans.${row.titanKey}.name`,
    realm: row.realm,
    q: row.q,
    r: row.r,
    maxHp: row.maxHp,
    currentHp: row.currentHp,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status,
    rewardsDistributedAt: row.rewardsDistributedAt
      ? row.rewardsDistributedAt.toISOString()
      : null,
    titleCosmeticId: template?.titleCosmeticId ?? null,
    rewardPool: template?.rewardPool ?? { relics: 0, ambrosia: 0, glory: 0 },
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getActiveRealmTitan(
  db: DelosDatabase,
  realm: RealmId,
  now: Date = new Date()
) {
  await syncWorldTitans(db, now);

  const rows = await db
    .select()
    .from(worldTitans)
    .where(
      and(
        eq(worldTitans.realm, realm),
        inArray(worldTitans.status, ['ACTIVE', 'ANNOUNCED'])
      )
    )
    .orderBy(desc(worldTitans.startsAt))
    .limit(1);

  return rows[0] ? formatTitanRow(rows[0]) : null;
}

export async function getTitansOverview(
  db: DelosDatabase,
  viewerUserId: string,
  now: Date = new Date()
) {
  await syncWorldTitans(db, now);

  const allTitans = await db
    .select()
    .from(worldTitans)
    .orderBy(desc(worldTitans.startsAt))
    .limit(15);

  const currentRow =
    allTitans.find((t) => t.status === 'ACTIVE') ??
    allTitans.find((t) => t.status === 'ANNOUNCED') ??
    allTitans[0] ??
    null;

  if (!currentRow) {
    return {
      currentTitan: null,
      recentTitans: [],
      playerLeaderboard: [],
      allianceLeaderboard: [],
      myContribution: null,
      myClaimedReward: null,
    };
  }

  const [contribs, claimedRows] = await Promise.all([
    db
      .select({
        userId: titanContributions.userId,
        username: users.username,
        god: users.god,
        equippedTitle: users.equippedTitle,
        allianceId: titanContributions.allianceId,
        allianceTag: alliances.tag,
        allianceName: alliances.name,
        damage: titanContributions.damage,
        attacksCount: titanContributions.attacksCount,
        updatedAt: titanContributions.updatedAt,
      })
      .from(titanContributions)
      .innerJoin(users, eq(titanContributions.userId, users.id))
      .leftJoin(alliances, eq(titanContributions.allianceId, alliances.id))
      .where(eq(titanContributions.titanId, currentRow.id))
      .orderBy(desc(titanContributions.damage)),
    db
      .select()
      .from(titanRewardsClaimed)
      .where(
        and(
          eq(titanRewardsClaimed.titanId, currentRow.id),
          eq(titanRewardsClaimed.userId, viewerUserId)
        )
      )
      .limit(1),
  ]);

  const allianceAgg = new Map<
    string,
    {
      allianceId: string;
      allianceTag: string;
      allianceName: string;
      totalDamage: number;
      attacksCount: number;
      membersCount: number;
    }
  >();

  for (const c of contribs) {
    if (!c.allianceId || !c.allianceTag) continue;
    const prev = allianceAgg.get(c.allianceId) ?? {
      allianceId: c.allianceId,
      allianceTag: c.allianceTag,
      allianceName: c.allianceName ?? c.allianceTag,
      totalDamage: 0,
      attacksCount: 0,
      membersCount: 0,
    };
    prev.totalDamage += c.damage;
    prev.attacksCount += c.attacksCount;
    prev.membersCount += 1;
    allianceAgg.set(c.allianceId, prev);
  }

  const allianceLeaderboard = Array.from(allianceAgg.values())
    .sort((a, b) => b.totalDamage - a.totalDamage)
    .map((entry, idx) => ({ rank: idx + 1, ...entry }));

  const playerLeaderboard = contribs.map((c, idx) => ({
    rank: idx + 1,
    userId: c.userId,
    username: c.username,
    god: c.god,
    equippedTitle: c.equippedTitle,
    allianceTag: c.allianceTag,
    damage: c.damage,
    attacksCount: c.attacksCount,
    updatedAt: c.updatedAt.toISOString(),
  }));

  const myContrib = playerLeaderboard.find((c) => c.userId === viewerUserId) ?? null;
  const myClaim = claimedRows[0]
    ? {
        relicsAwarded: claimedRows[0].relicsAwarded,
        ambrosiaAwarded: claimedRows[0].ambrosiaAwarded,
        titleUnlocked: claimedRows[0].titleUnlocked,
        claimedAt: claimedRows[0].claimedAt.toISOString(),
      }
    : null;

  return {
    currentTitan: formatTitanRow(currentRow),
    recentTitans: allTitans.map(formatTitanRow),
    playerLeaderboard,
    allianceLeaderboard,
    myContribution: myContrib,
    myClaimedReward: myClaim,
  };
}
