import { and, eq, gte, sql } from 'drizzle-orm';
import { withTransaction, type DelosDatabase } from '@/db';
import {
  allianceMembers,
  alliances,
  polises,
  userCosmetics,
  users,
} from '@/db/schema';
import {
  ALL_COSMETICS,
  getCosmeticById,
  type CosmeticCategory,
} from './registries';

export class CosmeticActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'CosmeticActionError';
    this.status = status;
    this.code = code;
  }
}

export const MIN_POLIS_NAME_LENGTH = 2;
export const MAX_POLIS_NAME_LENGTH = 32;
export const MAX_POLIS_NOTES_LENGTH = 2000;

export async function listCosmeticsCatalog(db: DelosDatabase, userId: string) {
  const [userRow, ownedRows, userPolises] = await Promise.all([
    db
      .select({
        ambrosia: users.ambrosia,
        equippedFrame: users.equippedFrame,
        equippedTitle: users.equippedTitle,
        equippedTheme: users.equippedTheme,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .then((rows) => rows[0]),
    db
      .select({ cosmeticId: userCosmetics.cosmeticId })
      .from(userCosmetics)
      .where(eq(userCosmetics.userId, userId)),
    db
      .select({
        id: polises.id,
        name: polises.name,
        skinId: polises.skinId,
        notes: polises.notes,
      })
      .from(polises)
      .where(eq(polises.userId, userId)),
  ]);

  if (!userRow) {
    throw new CosmeticActionError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const ownedSet = new Set(ownedRows.map((r) => r.cosmeticId));

  const items = ALL_COSMETICS.map((item) => {
    const owned = item.unlockSource === 'default' || ownedSet.has(item.id);
    const equipped =
      (item.category === 'portrait_frame' && userRow.equippedFrame === item.id) ||
      (item.category === 'title' && userRow.equippedTitle === item.id) ||
      (item.category === 'ui_theme' && userRow.equippedTheme === item.id) ||
      (item.category === 'polis_skin' && userPolises.some((p) => p.skinId === item.id));

    return {
      ...item,
      owned,
      equipped,
    };
  });

  return {
    ambrosia: userRow.ambrosia,
    equipped: {
      portrait_frame: userRow.equippedFrame,
      title: userRow.equippedTitle,
      ui_theme: userRow.equippedTheme,
    },
    polises: userPolises,
    items,
  };
}

/**
 * Atomically purchases a strictly cosmetic item using `ambrosia` only.
 * Never grants resources, faith, relics, time skips, or gameplay stats.
 */
export async function purchaseCosmetic(
  db: DelosDatabase,
  userId: string,
  cosmeticId: string,
  now: Date = new Date()
) {
  const item = getCosmeticById(cosmeticId);
  if (!item) {
    throw new CosmeticActionError(400, 'INVALID_COSMETIC', 'Unknown cosmetic item');
  }
  if (item.earnableOnly || item.unlockSource === 'titan' || item.unlockSource === 'poi') {
    throw new CosmeticActionError(
      400,
      'EARNABLE_ONLY',
      'This prestige cosmetic must be earned in-game and cannot be purchased'
    );
  }
  if (item.unlockSource === 'default') {
    throw new CosmeticActionError(409, 'ALREADY_OWNED', 'Default cosmetic is already owned');
  }

  return withTransaction(db, async (tx) => {
    const [existing] = await tx
      .select({ id: userCosmetics.id })
      .from(userCosmetics)
      .where(
        and(
          eq(userCosmetics.userId, userId),
          eq(userCosmetics.cosmeticId, item.id)
        )
      )
      .limit(1);

    if (existing) {
      throw new CosmeticActionError(409, 'ALREADY_OWNED', 'Cosmetic already owned');
    }

    const updatedUsers = await tx
      .update(users)
      .set({ ambrosia: sql`${users.ambrosia} - ${item.ambrosiaPrice}` })
      .where(and(eq(users.id, userId), gte(users.ambrosia, item.ambrosiaPrice)))
      .returning();

    if (updatedUsers.length === 0) {
      throw new CosmeticActionError(
        400,
        'INSUFFICIENT_AMBROSIA',
        `Insufficient ambrosia (need ${item.ambrosiaPrice})`
      );
    }

    const [unlocked] = await tx
      .insert(userCosmetics)
      .values({
        id: crypto.randomUUID(),
        userId,
        cosmeticId: item.id,
        unlockedAt: now,
      })
      .returning();

    return {
      cosmetic: item,
      unlockedAt: unlocked.unlockedAt.toISOString(),
      ambrosiaRemaining: updatedUsers[0].ambrosia,
    };
  });
}

export async function equipCosmetic(
  db: DelosDatabase,
  userId: string,
  input: {
    cosmeticId: string | null;
    category?: CosmeticCategory;
    polisId?: string;
  }
) {
  // Handle unequip when cosmeticId is null
  if (input.cosmeticId === null) {
    if (!input.category) {
      throw new CosmeticActionError(
        400,
        'CATEGORY_REQUIRED',
        'category is required when unequipping a cosmetic'
      );
    }

    if (input.category === 'portrait_frame') {
      await db
        .update(users)
        .set({ equippedFrame: null })
        .where(eq(users.id, userId));
      return { category: input.category, equippedId: null };
    }
    if (input.category === 'title') {
      await db
        .update(users)
        .set({ equippedTitle: null })
        .where(eq(users.id, userId));
      return { category: input.category, equippedId: null };
    }
    if (input.category === 'ui_theme') {
      await db
        .update(users)
        .set({ equippedTheme: null })
        .where(eq(users.id, userId));
      return { category: input.category, equippedId: null };
    }
    if (input.category === 'polis_skin') {
      if (!input.polisId) {
        throw new CosmeticActionError(
          400,
          'POLIS_REQUIRED',
          'polisId is required for polis_skin'
        );
      }
      const updated = await db
        .update(polises)
        .set({ skinId: null })
        .where(and(eq(polises.id, input.polisId), eq(polises.userId, userId)))
        .returning();
      if (updated.length === 0) {
        throw new CosmeticActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
      }
      return { category: input.category, polisId: input.polisId, equippedId: null };
    }
    if (input.category === 'alliance_banner') {
      const [membership] = await db
        .select({
          allianceId: allianceMembers.allianceId,
          role: allianceMembers.role,
        })
        .from(allianceMembers)
        .where(eq(allianceMembers.userId, userId))
        .limit(1);
      if (
        !membership ||
        (membership.role !== 'FOUNDER' && membership.role !== 'LEADER')
      ) {
        throw new CosmeticActionError(
          403,
          'FORBIDDEN',
          'Only alliance founders or leaders can change the alliance banner'
        );
      }
      await db
        .update(alliances)
        .set({ bannerKey: 'default' })
        .where(eq(alliances.id, membership.allianceId));
      return { category: input.category, equippedId: 'default' };
    }
  }

  const item = getCosmeticById(input.cosmeticId ?? '');
  if (!item) {
    throw new CosmeticActionError(400, 'INVALID_COSMETIC', 'Unknown cosmetic item');
  }

  if (item.unlockSource !== 'default') {
    const [owned] = await db
      .select({ id: userCosmetics.id })
      .from(userCosmetics)
      .where(
        and(
          eq(userCosmetics.userId, userId),
          eq(userCosmetics.cosmeticId, item.id)
        )
      )
      .limit(1);

    if (!owned) {
      throw new CosmeticActionError(
        403,
        'COSMETIC_NOT_OWNED',
        'You do not own this cosmetic item'
      );
    }
  }

  if (item.category === 'portrait_frame') {
    await db
      .update(users)
      .set({ equippedFrame: item.id })
      .where(eq(users.id, userId));
    return { category: item.category, equippedId: item.id };
  }

  if (item.category === 'title') {
    await db
      .update(users)
      .set({ equippedTitle: item.id })
      .where(eq(users.id, userId));
    return { category: item.category, equippedId: item.id };
  }

  if (item.category === 'ui_theme') {
    await db
      .update(users)
      .set({ equippedTheme: item.id })
      .where(eq(users.id, userId));
    return { category: item.category, equippedId: item.id };
  }

  if (item.category === 'polis_skin') {
    if (!input.polisId) {
      throw new CosmeticActionError(
        400,
        'POLIS_REQUIRED',
        'polisId is required to equip a polis skin'
      );
    }
    const updated = await db
      .update(polises)
      .set({ skinId: item.id })
      .where(and(eq(polises.id, input.polisId), eq(polises.userId, userId)))
      .returning();
    if (updated.length === 0) {
      throw new CosmeticActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
    }
    return {
      category: item.category,
      polisId: updated[0].id,
      equippedId: updated[0].skinId,
    };
  }

  // alliance_banner
  const [membership] = await db
    .select({
      allianceId: allianceMembers.allianceId,
      role: allianceMembers.role,
    })
    .from(allianceMembers)
    .where(eq(allianceMembers.userId, userId))
    .limit(1);

  if (
    !membership ||
    (membership.role !== 'FOUNDER' && membership.role !== 'LEADER')
  ) {
    throw new CosmeticActionError(
      403,
      'FORBIDDEN',
      'Only alliance founders or leaders can equip an alliance banner'
    );
  }

  await db
    .update(alliances)
    .set({ bannerKey: item.id })
    .where(eq(alliances.id, membership.allianceId));

  return {
    category: item.category,
    allianceId: membership.allianceId,
    equippedId: item.id,
  };
}

/**
 * Non-competitive QoL: rename an owned polis.
 */
export async function renamePolis(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  rawName: string
) {
  const cleaned = rawName.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length < MIN_POLIS_NAME_LENGTH || cleaned.length > MAX_POLIS_NAME_LENGTH) {
    throw new CosmeticActionError(
      400,
      'INVALID_POLIS_NAME',
      `Polis name must be between ${MIN_POLIS_NAME_LENGTH} and ${MAX_POLIS_NAME_LENGTH} characters`
    );
  }

  const [updated] = await db
    .update(polises)
    .set({ name: cleaned })
    .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
    .returning();

  if (!updated) {
    throw new CosmeticActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return { id: updated.id, name: updated.name };
}

/**
 * Non-competitive QoL: update private tactical notes on an owned polis.
 */
export async function updatePolisNotes(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  rawNotes: string
) {
  const cleaned = rawNotes.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (cleaned.length > MAX_POLIS_NOTES_LENGTH) {
    throw new CosmeticActionError(
      400,
      'NOTES_TOO_LONG',
      `Tactical notes must be at most ${MAX_POLIS_NOTES_LENGTH} characters`
    );
  }

  const [updated] = await db
    .update(polises)
    .set({ notes: cleaned })
    .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
    .returning();

  if (!updated) {
    throw new CosmeticActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return { id: updated.id, notes: updated.notes };
}
