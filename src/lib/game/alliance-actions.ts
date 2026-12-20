import { and, desc, eq, gte, inArray, or, sql } from 'drizzle-orm';
import { withTransaction, type DelosDatabase } from '@/db';
import {
  allianceApplications,
  allianceDiplomacy,
  allianceMembers,
  alliances,
  expeditions,
  polises,
  sacGroups,
  users,
  worldTerritories,
} from '@/db/schema';
import {
  AllianceBannerKeySchema,
  AllianceNameSchema,
  AllianceTagSchema,
  canAllianceRolePerform,
  canChangeAllianceRole,
  canKickAllianceMember,
  canonicalAlliancePair,
  validateSacWindowTimestamp,
  type AllianceRole,
  type DiplomacyStatus,
  type SacMissionType,
  type SacTargetType,
} from './alliances';
import { extractDelosEmbeds, sanitizeMarkdown } from './markdown';
import { parseTerritoryBonus } from './territories';
import { syncPolisState } from './sync';

export class AllianceActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AllianceActionError';
    this.status = status;
    this.code = code;
  }
}

export async function getUserMembership(db: DelosDatabase, userId: string) {
  const [row] = await db
    .select()
    .from(allianceMembers)
    .where(eq(allianceMembers.userId, userId))
    .limit(1);
  return row ?? null;
}

export async function listAlliancesDirectory(db: DelosDatabase, userId: string) {
  const [allAllianceRows, allMembers, ownMembership] = await Promise.all([
    db.select().from(alliances).orderBy(desc(alliances.createdAt)),
    db.select().from(allianceMembers),
    getUserMembership(db, userId),
  ]);

  const memberCountByAlliance = new Map<string, number>();
  for (const m of allMembers) {
    memberCountByAlliance.set(
      m.allianceId,
      (memberCountByAlliance.get(m.allianceId) ?? 0) + 1
    );
  }

  const directory = allAllianceRows.map((a) => ({
    id: a.id,
    name: a.name,
    tag: a.tag,
    bannerKey: a.bannerKey,
    founderUserId: a.founderUserId,
    memberCount: memberCountByAlliance.get(a.id) ?? 0,
    isOwnAlliance: ownMembership?.allianceId === a.id,
    createdAt: a.createdAt.toISOString(),
  }));

  const ownAlliance = ownMembership
    ? {
        allianceId: ownMembership.allianceId,
        role: ownMembership.role,
        joinedAt: ownMembership.joinedAt.toISOString(),
      }
    : null;

  return { alliances: directory, ownAlliance };
}

export async function createAlliance(
  db: DelosDatabase,
  userId: string,
  input: {
    name: string;
    tag: string;
    descriptionMd?: string;
    bannerKey?: string;
  },
  now: Date = new Date()
) {
  const nameParsed = AllianceNameSchema.safeParse(input.name);
  if (!nameParsed.success) {
    throw new AllianceActionError(
      400,
      'INVALID_ALLIANCE_NAME',
      nameParsed.error.issues[0]?.message ?? 'Invalid alliance name'
    );
  }
  const tagParsed = AllianceTagSchema.safeParse(input.tag);
  if (!tagParsed.success) {
    throw new AllianceActionError(
      400,
      'INVALID_ALLIANCE_TAG',
      tagParsed.error.issues[0]?.message ?? 'Invalid alliance tag'
    );
  }
  const bannerParsed = AllianceBannerKeySchema.safeParse(
    input.bannerKey ?? 'default'
  );
  if (!bannerParsed.success) {
    throw new AllianceActionError(
      400,
      'INVALID_BANNER_KEY',
      'Invalid banner key'
    );
  }

  const descriptionMd = sanitizeMarkdown(input.descriptionMd ?? '');

  return withTransaction(db, async (tx) => {
    const existingMembership = await getUserMembership(tx, userId);
    if (existingMembership) {
      throw new AllianceActionError(
        409,
        'ALREADY_IN_ALLIANCE',
        'You must leave your current alliance before founding a new one'
      );
    }

    const dup = await tx
      .select({ id: alliances.id, name: alliances.name, tag: alliances.tag })
      .from(alliances)
      .where(
        or(
          eq(alliances.name, nameParsed.data),
          eq(alliances.tag, tagParsed.data)
        )
      )
      .limit(1);
    if (dup.length > 0) {
      throw new AllianceActionError(
        409,
        'ALLIANCE_EXISTS',
        'An alliance with that name or tag already exists'
      );
    }

    const allianceId = crypto.randomUUID();
    const [created] = await tx
      .insert(alliances)
      .values({
        id: allianceId,
        name: nameParsed.data,
        tag: tagParsed.data,
        descriptionMd,
        bannerKey: bannerParsed.data,
        founderUserId: userId,
        treasuryWood: 0,
        treasuryStone: 0,
        treasuryGrain: 0,
        treasuryGold: 0,
        createdAt: now,
      })
      .returning();

    await tx.insert(allianceMembers).values({
      id: crypto.randomUUID(),
      allianceId,
      userId,
      role: 'FOUNDER',
      joinedAt: now,
    });

    // Clear any pending applications the founder had elsewhere
    await tx
      .delete(allianceApplications)
      .where(eq(allianceApplications.userId, userId));

    return {
      alliance: {
        id: created.id,
        name: created.name,
        tag: created.tag,
        descriptionMd: sanitizeMarkdown(created.descriptionMd),
        bannerKey: created.bannerKey,
        founderUserId: created.founderUserId,
        treasury: {
          wood: created.treasuryWood,
          stone: created.treasuryStone,
          grain: created.treasuryGrain,
          gold: created.treasuryGold,
        },
        createdAt: created.createdAt.toISOString(),
      },
      role: 'FOUNDER' as AllianceRole,
    };
  });
}

export async function getAllianceDetail(
  db: DelosDatabase,
  allianceId: string,
  viewerUserId: string
) {
  const [alliance] = await db
    .select()
    .from(alliances)
    .where(eq(alliances.id, allianceId))
    .limit(1);

  if (!alliance) {
    throw new AllianceActionError(404, 'ALLIANCE_NOT_FOUND', 'Alliance not found');
  }

  const [memberRows, dipRows, territoryRows, viewerMembership] =
    await Promise.all([
      db
        .select({
          id: allianceMembers.id,
          userId: allianceMembers.userId,
          role: allianceMembers.role,
          joinedAt: allianceMembers.joinedAt,
          username: users.username,
          god: users.god,
        })
        .from(allianceMembers)
        .innerJoin(users, eq(allianceMembers.userId, users.id))
        .where(eq(allianceMembers.allianceId, allianceId)),
      db
        .select()
        .from(allianceDiplomacy)
        .where(
          or(
            eq(allianceDiplomacy.allianceAId, allianceId),
            eq(allianceDiplomacy.allianceBId, allianceId)
          )
        ),
      db
        .select()
        .from(worldTerritories)
        .where(eq(worldTerritories.ownerAllianceId, allianceId)),
      getUserMembership(db, viewerUserId),
    ]);

  const isMember = viewerMembership?.allianceId === allianceId;
  const canManageApps =
    isMember &&
    viewerMembership !== null &&
    canAllianceRolePerform(viewerMembership.role, 'manageApplications');

  const [applicationRows, sacRows] = await Promise.all([
    canManageApps
      ? db
          .select({
            id: allianceApplications.id,
            userId: allianceApplications.userId,
            username: users.username,
            message: allianceApplications.message,
            status: allianceApplications.status,
            createdAt: allianceApplications.createdAt,
          })
          .from(allianceApplications)
          .innerJoin(users, eq(allianceApplications.userId, users.id))
          .where(
            and(
              eq(allianceApplications.allianceId, allianceId),
              eq(allianceApplications.status, 'PENDING')
            )
          )
          .orderBy(desc(allianceApplications.createdAt))
      : Promise.resolve([]),
    isMember
      ? db
          .select()
          .from(sacGroups)
          .where(
            and(
              eq(sacGroups.allianceId, allianceId),
              eq(sacGroups.status, 'OPEN')
            )
          )
          .orderBy(desc(sacGroups.createdAt))
      : Promise.resolve([]),
  ]);

  const otherAllianceIds = Array.from(
    new Set(
      dipRows.map((d) =>
        d.allianceAId === allianceId ? d.allianceBId : d.allianceAId
      )
    )
  );
  const otherAlliances =
    otherAllianceIds.length > 0
      ? await db
          .select({ id: alliances.id, name: alliances.name, tag: alliances.tag })
          .from(alliances)
          .where(inArray(alliances.id, otherAllianceIds))
      : [];
  const otherAllianceMap = new Map(otherAlliances.map((a) => [a.id, a]));

  const sanitizedDescription = sanitizeMarkdown(alliance.descriptionMd);

  return {
    id: alliance.id,
    name: alliance.name,
    tag: alliance.tag,
    descriptionMd: sanitizedDescription,
    embeds: extractDelosEmbeds(sanitizedDescription),
    bannerKey: alliance.bannerKey,
    founderUserId: alliance.founderUserId,
    isMember,
    viewerRole: isMember ? viewerMembership?.role ?? null : null,
    treasury: isMember
      ? {
          wood: alliance.treasuryWood,
          stone: alliance.treasuryStone,
          grain: alliance.treasuryGrain,
          gold: alliance.treasuryGold,
        }
      : null,
    members: memberRows.map((m) => ({
      id: m.id,
      userId: m.userId,
      username: m.username,
      god: m.god,
      role: m.role,
      joinedAt: m.joinedAt.toISOString(),
    })),
    diplomacy: dipRows.map((d) => {
      const otherId =
        d.allianceAId === allianceId ? d.allianceBId : d.allianceAId;
      const other = otherAllianceMap.get(otherId);
      return {
        id: d.id,
        allianceId: otherId,
        allianceName: other?.name ?? otherId,
        allianceTag: other?.tag ?? '',
        status: d.status,
        declaredByAllianceId: d.declaredByAllianceId,
        updatedAt: d.updatedAt.toISOString(),
      };
    }),
    territories: territoryRows.map((t) => ({
      id: t.id,
      realm: t.realm,
      q: t.q,
      r: t.r,
      type: t.type,
      nameKey: t.nameKey,
      bonus: parseTerritoryBonus(t.bonusJson),
      capturedAt: t.capturedAt ? t.capturedAt.toISOString() : null,
    })),
    applications: applicationRows.map((app) => ({
      id: app.id,
      userId: app.userId,
      username: app.username,
      message: sanitizeMarkdown(app.message),
      status: app.status,
      createdAt: app.createdAt.toISOString(),
    })),
    sacGroups: sacRows.map((s) => ({
      id: s.id,
      missionType: s.missionType,
      targetType: s.targetType,
      targetId: s.targetId,
      targetRealm: s.targetRealm,
      targetQ: s.targetQ,
      targetR: s.targetR,
      windowArrivesAt: s.windowArrivesAt.toISOString(),
      status: s.status,
      creatorUserId: s.creatorUserId,
    })),
    createdAt: alliance.createdAt.toISOString(),
  };
}

export async function updateAllianceProfile(
  db: DelosDatabase,
  userId: string,
  allianceId: string,
  input: {
    descriptionMd?: string;
    bannerKey?: string;
  }
) {
  const membership = await getUserMembership(db, userId);
  if (!membership || membership.allianceId !== allianceId) {
    throw new AllianceActionError(403, 'FORBIDDEN', 'Not a member of this alliance');
  }
  if (!canAllianceRolePerform(membership.role, 'editProfile')) {
    throw new AllianceActionError(
      403,
      'FORBIDDEN',
      'Only founder or leader can edit alliance profile'
    );
  }

  const updateSet: Partial<typeof alliances.$inferInsert> = {};
  if (input.descriptionMd !== undefined) {
    updateSet.descriptionMd = sanitizeMarkdown(input.descriptionMd);
  }
  if (input.bannerKey !== undefined) {
    const parsed = AllianceBannerKeySchema.safeParse(input.bannerKey);
    if (!parsed.success) {
      throw new AllianceActionError(400, 'INVALID_BANNER_KEY', 'Invalid banner key');
    }
    updateSet.bannerKey = parsed.data;
  }

  const [updated] = await db
    .update(alliances)
    .set(updateSet)
    .where(eq(alliances.id, allianceId))
    .returning();

  if (!updated) {
    throw new AllianceActionError(404, 'ALLIANCE_NOT_FOUND', 'Alliance not found');
  }

  return {
    id: updated.id,
    descriptionMd: sanitizeMarkdown(updated.descriptionMd),
    bannerKey: updated.bannerKey,
  };
}

export async function applyToAlliance(
  db: DelosDatabase,
  userId: string,
  allianceId: string,
  message = '',
  now: Date = new Date()
) {
  const [alliance] = await db
    .select({ id: alliances.id })
    .from(alliances)
    .where(eq(alliances.id, allianceId))
    .limit(1);
  if (!alliance) {
    throw new AllianceActionError(404, 'ALLIANCE_NOT_FOUND', 'Alliance not found');
  }

  const membership = await getUserMembership(db, userId);
  if (membership) {
    throw new AllianceActionError(
      409,
      'ALREADY_IN_ALLIANCE',
      'You already belong to an alliance'
    );
  }

  const cleanMessage = sanitizeMarkdown(message).slice(0, 500);

  const [existing] = await db
    .select()
    .from(allianceApplications)
    .where(
      and(
        eq(allianceApplications.allianceId, allianceId),
        eq(allianceApplications.userId, userId)
      )
    )
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(allianceApplications)
      .set({ message: cleanMessage, status: 'PENDING', createdAt: now })
      .where(eq(allianceApplications.id, existing.id))
      .returning();
    return {
      application: {
        id: updated.id,
        allianceId: updated.allianceId,
        userId: updated.userId,
        message: updated.message,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
      },
    };
  }

  const [created] = await db
    .insert(allianceApplications)
    .values({
      id: crypto.randomUUID(),
      allianceId,
      userId,
      message: cleanMessage,
      status: 'PENDING',
      createdAt: now,
    })
    .returning();

  return {
    application: {
      id: created.id,
      allianceId: created.allianceId,
      userId: created.userId,
      message: created.message,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    },
  };
}

export async function reviewAllianceApplication(
  db: DelosDatabase,
  actorUserId: string,
  allianceId: string,
  applicationId: string,
  decision: 'ACCEPT' | 'REJECT',
  now: Date = new Date()
) {
  return withTransaction(db, async (tx) => {
    const membership = await getUserMembership(tx, actorUserId);
    if (!membership || membership.allianceId !== allianceId) {
      throw new AllianceActionError(403, 'FORBIDDEN', 'Not a member of this alliance');
    }
    if (!canAllianceRolePerform(membership.role, 'manageApplications')) {
      throw new AllianceActionError(
        403,
        'FORBIDDEN',
        'Insufficient role to review applications'
      );
    }

    const [app] = await tx
      .select()
      .from(allianceApplications)
      .where(
        and(
          eq(allianceApplications.id, applicationId),
          eq(allianceApplications.allianceId, allianceId)
        )
      )
      .limit(1);
    if (!app || app.status !== 'PENDING') {
      throw new AllianceActionError(
        404,
        'APPLICATION_NOT_FOUND',
        'Pending application not found'
      );
    }

    const nextStatus = decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
    const claimed = await tx
      .update(allianceApplications)
      .set({ status: nextStatus })
      .where(
        and(
          eq(allianceApplications.id, app.id),
          eq(allianceApplications.status, 'PENDING')
        )
      )
      .returning();

    if (claimed.length === 0) {
      throw new AllianceActionError(
        409,
        'APPLICATION_ALREADY_REVIEWED',
        'Application already reviewed'
      );
    }

    if (decision === 'ACCEPT') {
      const applicantMembership = await getUserMembership(tx, app.userId);
      if (applicantMembership) {
        throw new AllianceActionError(
          409,
          'APPLICANT_ALREADY_IN_ALLIANCE',
          'Applicant has already joined another alliance'
        );
      }

      await tx.insert(allianceMembers).values({
        id: crypto.randomUUID(),
        allianceId,
        userId: app.userId,
        role: 'MEMBER',
        joinedAt: now,
      });

      // Clean up other pending applications from the accepted user
      await tx
        .update(allianceApplications)
        .set({ status: 'REJECTED' })
        .where(
          and(
            eq(allianceApplications.userId, app.userId),
            eq(allianceApplications.status, 'PENDING')
          )
        );
    }

    return {
      applicationId: app.id,
      status: nextStatus,
      userId: app.userId,
    };
  });
}

export async function manageAllianceMember(
  db: DelosDatabase,
  actorUserId: string,
  allianceId: string,
  memberIdOrUserId: string,
  input: {
    action: 'SET_ROLE' | 'KICK' | 'LEAVE';
    role?: AllianceRole;
  }
) {
  return withTransaction(db, async (tx) => {
    const actorMembership = await getUserMembership(tx, actorUserId);
    if (!actorMembership || actorMembership.allianceId !== allianceId) {
      throw new AllianceActionError(403, 'FORBIDDEN', 'Not a member of this alliance');
    }

    if (input.action === 'LEAVE') {
      if (actorMembership.role === 'FOUNDER') {
        throw new AllianceActionError(
          400,
          'FOUNDER_CANNOT_LEAVE',
          'Founder cannot leave the alliance without transferring or disbanding'
        );
      }
      await tx
        .delete(allianceMembers)
        .where(eq(allianceMembers.id, actorMembership.id));
      return { action: 'LEAVE', userId: actorUserId };
    }

    const [target] = await tx
      .select()
      .from(allianceMembers)
      .where(
        and(
          eq(allianceMembers.allianceId, allianceId),
          or(
            eq(allianceMembers.id, memberIdOrUserId),
            eq(allianceMembers.userId, memberIdOrUserId)
          )
        )
      )
      .limit(1);

    if (!target) {
      throw new AllianceActionError(404, 'MEMBER_NOT_FOUND', 'Member not found');
    }

    if (input.action === 'KICK') {
      if (!canKickAllianceMember(actorMembership.role, target.role)) {
        throw new AllianceActionError(
          403,
          'FORBIDDEN',
          'Insufficient role to kick this member'
        );
      }
      await tx.delete(allianceMembers).where(eq(allianceMembers.id, target.id));
      return { action: 'KICK', userId: target.userId };
    }

    if (!input.role) {
      throw new AllianceActionError(400, 'ROLE_REQUIRED', 'New role is required');
    }
    if (!canChangeAllianceRole(actorMembership.role, target.role, input.role)) {
      throw new AllianceActionError(
        403,
        'FORBIDDEN',
        'Insufficient role to assign that rank'
      );
    }

    const [updated] = await tx
      .update(allianceMembers)
      .set({ role: input.role })
      .where(eq(allianceMembers.id, target.id))
      .returning();

    return {
      action: 'SET_ROLE',
      memberId: updated.id,
      userId: updated.userId,
      role: updated.role,
    };
  });
}

export async function setAllianceDiplomacy(
  db: DelosDatabase,
  actorUserId: string,
  allianceId: string,
  targetAllianceId: string,
  status: DiplomacyStatus | 'NEUTRAL',
  now: Date = new Date()
) {
  const actorMembership = await getUserMembership(db, actorUserId);
  if (!actorMembership || actorMembership.allianceId !== allianceId) {
    throw new AllianceActionError(403, 'FORBIDDEN', 'Not a member of this alliance');
  }
  if (!canAllianceRolePerform(actorMembership.role, 'manageDiplomacy')) {
    throw new AllianceActionError(
      403,
      'FORBIDDEN',
      'Only founder or leader can manage diplomacy'
    );
  }
  if (allianceId === targetAllianceId) {
    throw new AllianceActionError(
      400,
      'INVALID_TARGET',
      'Cannot declare diplomacy with your own alliance'
    );
  }

  const [targetAlliance] = await db
    .select({ id: alliances.id })
    .from(alliances)
    .where(eq(alliances.id, targetAllianceId))
    .limit(1);
  if (!targetAlliance) {
    throw new AllianceActionError(
      404,
      'TARGET_ALLIANCE_NOT_FOUND',
      'Target alliance not found'
    );
  }

  const [allianceAId, allianceBId] = canonicalAlliancePair(
    allianceId,
    targetAllianceId
  );

  if (status === 'NEUTRAL') {
    await db
      .delete(allianceDiplomacy)
      .where(
        and(
          eq(allianceDiplomacy.allianceAId, allianceAId),
          eq(allianceDiplomacy.allianceBId, allianceBId)
        )
      );
    return { allianceAId, allianceBId, status: 'NEUTRAL' as const };
  }

  const [existing] = await db
    .select()
    .from(allianceDiplomacy)
    .where(
      and(
        eq(allianceDiplomacy.allianceAId, allianceAId),
        eq(allianceDiplomacy.allianceBId, allianceBId)
      )
    )
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(allianceDiplomacy)
      .set({
        status,
        declaredByAllianceId: allianceId,
        updatedAt: now,
      })
      .where(eq(allianceDiplomacy.id, existing.id))
      .returning();
    return {
      id: updated.id,
      allianceAId: updated.allianceAId,
      allianceBId: updated.allianceBId,
      status: updated.status,
      declaredByAllianceId: updated.declaredByAllianceId,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  const [created] = await db
    .insert(allianceDiplomacy)
    .values({
      id: crypto.randomUUID(),
      allianceAId,
      allianceBId,
      status,
      declaredByAllianceId: allianceId,
      updatedAt: now,
    })
    .returning();

  return {
    id: created.id,
    allianceAId: created.allianceAId,
    allianceBId: created.allianceBId,
    status: created.status,
    declaredByAllianceId: created.declaredByAllianceId,
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function contributeToAllianceTreasury(
  db: DelosDatabase,
  userId: string,
  allianceId: string,
  input: {
    polisId: string;
    wood?: number;
    stone?: number;
    grain?: number;
    gold?: number;
  },
  now: Date = new Date()
) {
  const wood = Math.max(0, Math.floor(input.wood ?? 0));
  const stone = Math.max(0, Math.floor(input.stone ?? 0));
  const grain = Math.max(0, Math.floor(input.grain ?? 0));
  const gold = Math.max(0, Math.floor(input.gold ?? 0));

  if (wood + stone + grain + gold <= 0) {
    throw new AllianceActionError(
      400,
      'EMPTY_CONTRIBUTION',
      'Contribution must include at least 1 resource'
    );
  }

  const membership = await getUserMembership(db, userId);
  if (!membership || membership.allianceId !== allianceId) {
    throw new AllianceActionError(403, 'FORBIDDEN', 'Not a member of this alliance');
  }

  await syncPolisState(input.polisId, { db, now });

  return withTransaction(db, async (tx) => {
    const deducted = await tx
      .update(polises)
      .set({
        wood: sql`${polises.wood} - ${wood}`,
        stone: sql`${polises.stone} - ${stone}`,
        grain: sql`${polises.grain} - ${grain}`,
        gold: sql`${polises.gold} - ${gold}`,
      })
      .where(
        and(
          eq(polises.id, input.polisId),
          eq(polises.userId, userId),
          gte(polises.wood, wood),
          gte(polises.stone, stone),
          gte(polises.grain, grain),
          gte(polises.gold, gold)
        )
      )
      .returning();

    if (deducted.length === 0) {
      throw new AllianceActionError(
        409,
        'INSUFFICIENT_RESOURCES',
        'Insufficient resources or polis not owned'
      );
    }

    const [updatedAlliance] = await tx
      .update(alliances)
      .set({
        treasuryWood: sql`${alliances.treasuryWood} + ${wood}`,
        treasuryStone: sql`${alliances.treasuryStone} + ${stone}`,
        treasuryGrain: sql`${alliances.treasuryGrain} + ${grain}`,
        treasuryGold: sql`${alliances.treasuryGold} + ${gold}`,
      })
      .where(eq(alliances.id, allianceId))
      .returning();

    return {
      contributed: { wood, stone, grain, gold },
      treasury: {
        wood: updatedAlliance.treasuryWood,
        stone: updatedAlliance.treasuryStone,
        grain: updatedAlliance.treasuryGrain,
        gold: updatedAlliance.treasuryGold,
      },
    };
  });
}

export async function listAllianceSacGroups(
  db: DelosDatabase,
  userId: string,
  allianceId: string
) {
  const membership = await getUserMembership(db, userId);
  if (!membership || membership.allianceId !== allianceId) {
    throw new AllianceActionError(403, 'FORBIDDEN', 'Not a member of this alliance');
  }

  const groups = await db
    .select()
    .from(sacGroups)
    .where(eq(sacGroups.allianceId, allianceId))
    .orderBy(desc(sacGroups.createdAt))
    .limit(50);

  const groupIds = groups.map((g) => g.id);
  const participantRows =
    groupIds.length > 0
      ? await db
          .select({
            id: expeditions.id,
            sacGroupId: expeditions.sacGroupId,
            userId: expeditions.userId,
            username: users.username,
            missionType: expeditions.missionType,
            status: expeditions.status,
            arrivesAt: expeditions.arrivesAt,
          })
          .from(expeditions)
          .innerJoin(users, eq(expeditions.userId, users.id))
          .where(inArray(expeditions.sacGroupId, groupIds))
      : [];

  return {
    sacGroups: groups.map((g) => ({
      id: g.id,
      allianceId: g.allianceId,
      creatorUserId: g.creatorUserId,
      missionType: g.missionType,
      targetType: g.targetType,
      targetId: g.targetId,
      targetRealm: g.targetRealm,
      targetQ: g.targetQ,
      targetR: g.targetR,
      windowArrivesAt: g.windowArrivesAt.toISOString(),
      status: g.status,
      createdAt: g.createdAt.toISOString(),
      participants: participantRows
        .filter((p) => p.sacGroupId === g.id)
        .map((p) => ({
          expeditionId: p.id,
          userId: p.userId,
          username: p.username,
          missionType: p.missionType,
          status: p.status,
          arrivesAt: p.arrivesAt.toISOString(),
        })),
    })),
  };
}

export async function createAllianceSacGroup(
  db: DelosDatabase,
  userId: string,
  allianceId: string,
  input: {
    missionType: SacMissionType;
    targetType: SacTargetType;
    targetId: string;
    windowArrivesAt: Date;
  },
  now: Date = new Date()
) {
  const membership = await getUserMembership(db, userId);
  if (!membership || membership.allianceId !== allianceId) {
    throw new AllianceActionError(403, 'FORBIDDEN', 'Not a member of this alliance');
  }
  if (!canAllianceRolePerform(membership.role, 'createSac')) {
    throw new AllianceActionError(
      403,
      'FORBIDDEN',
      'Only officers, leaders, or founder can create SAC groups'
    );
  }

  const windowCheck = validateSacWindowTimestamp(input.windowArrivesAt, now);
  if (!windowCheck.ok) {
    throw new AllianceActionError(400, windowCheck.code, windowCheck.message);
  }

  let targetRealm;
  let targetQ: number;
  let targetR: number;

  if (input.targetType === 'territory') {
    const [territory] = await db
      .select()
      .from(worldTerritories)
      .where(eq(worldTerritories.id, input.targetId))
      .limit(1);
    if (!territory) {
      throw new AllianceActionError(404, 'TERRITORY_NOT_FOUND', 'Territory not found');
    }
    targetRealm = territory.realm;
    targetQ = territory.q;
    targetR = territory.r;
  } else {
    const [polis] = await db
      .select()
      .from(polises)
      .where(eq(polises.id, input.targetId))
      .limit(1);
    if (!polis) {
      throw new AllianceActionError(404, 'POLIS_NOT_FOUND', 'Target polis not found');
    }
    targetRealm = polis.realm;
    targetQ = polis.q;
    targetR = polis.r;
  }

  const [created] = await db
    .insert(sacGroups)
    .values({
      id: crypto.randomUUID(),
      allianceId,
      creatorUserId: userId,
      missionType: input.missionType,
      targetType: input.targetType,
      targetId: input.targetId,
      targetRealm,
      targetQ,
      targetR,
      windowArrivesAt: input.windowArrivesAt,
      status: 'OPEN',
      createdAt: now,
    })
    .returning();

  return {
    sacGroup: {
      id: created.id,
      allianceId: created.allianceId,
      creatorUserId: created.creatorUserId,
      missionType: created.missionType,
      targetType: created.targetType,
      targetId: created.targetId,
      targetRealm: created.targetRealm,
      targetQ: created.targetQ,
      targetR: created.targetR,
      windowArrivesAt: created.windowArrivesAt.toISOString(),
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    },
  };
}
