import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { withTransaction, type DelosDatabase } from '@/db';
import {
  buildings,
  expeditions,
  marketNpcUsage,
  marketOffers,
  polises,
  serverConfig,
  transferLedger,
  users,
} from '@/db/schema';
import {
  computeMerchantConvoyDurationSeconds,
  computeNpcExchange,
  evaluateAntiPushing,
  getUtcDayKey,
  MARKET_OFFER_TTL_MS,
  validateMarketOffer,
} from './market';
import { getUserPointsSnapshot } from './pvp-actions';
import type { CoreResourceKey, EraNumber } from './registries';
import { expireStaleMarketOffers, syncPolisState } from './sync';

export class MarketActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'MarketActionError';
    this.status = status;
    this.code = code;
  }
}

function parseEra(value: number): EraNumber {
  if (value === 2 || value === 3 || value === 4) return value;
  return 1;
}

async function getPolisMarketLevel(db: DelosDatabase, polisId: string): Promise<number> {
  const [row] = await db
    .select({ level: buildings.level })
    .from(buildings)
    .where(and(eq(buildings.polisId, polisId), eq(buildings.type, 'MARKET')))
    .limit(1);
  return row?.level ?? 0;
}

export async function getSentTodayValue(
  db: DelosDatabase,
  senderUserId: string,
  receiverUserId: string,
  dayKey: string
): Promise<number> {
  const rows = await db
    .select({ amountValue: transferLedger.amountValue })
    .from(transferLedger)
    .where(
      and(
        eq(transferLedger.senderUserId, senderUserId),
        eq(transferLedger.receiverUserId, receiverUserId),
        eq(transferLedger.dayKey, dayKey)
      )
    );
  return rows.reduce((acc, r) => acc + r.amountValue, 0);
}

export async function recordTransferLedgerEntry(
  tx: DelosDatabase,
  senderUserId: string,
  receiverUserId: string,
  dayKey: string,
  amountValue: number,
  now: Date
): Promise<void> {
  const qty = Math.max(0, Math.floor(amountValue));
  if (qty <= 0) return;
  await tx.insert(transferLedger).values({
    id: crypto.randomUUID(),
    senderUserId,
    receiverUserId,
    dayKey,
    amountValue: qty,
    createdAt: now,
  });
}

async function deductCoreResource(
  tx: DelosDatabase,
  polisId: string,
  resource: CoreResourceKey,
  amount: number
): Promise<boolean> {
  const qty = Math.max(0, Math.floor(amount));
  if (qty <= 0) return true;

  if (resource === 'wood') {
    const res = await tx
      .update(polises)
      .set({ wood: sql`${polises.wood} - ${qty}` })
      .where(and(eq(polises.id, polisId), gte(polises.wood, qty)))
      .returning();
    return res.length > 0;
  }
  if (resource === 'stone') {
    const res = await tx
      .update(polises)
      .set({ stone: sql`${polises.stone} - ${qty}` })
      .where(and(eq(polises.id, polisId), gte(polises.stone, qty)))
      .returning();
    return res.length > 0;
  }
  if (resource === 'grain') {
    const res = await tx
      .update(polises)
      .set({ grain: sql`${polises.grain} - ${qty}` })
      .where(and(eq(polises.id, polisId), gte(polises.grain, qty)))
      .returning();
    return res.length > 0;
  }
  const res = await tx
    .update(polises)
    .set({ gold: sql`${polises.gold} - ${qty}` })
    .where(and(eq(polises.id, polisId), gte(polises.gold, qty)))
    .returning();
  return res.length > 0;
}

async function creditCoreResource(
  tx: DelosDatabase,
  polisId: string,
  resource: CoreResourceKey,
  amount: number
): Promise<void> {
  const qty = Math.max(0, Math.floor(amount));
  if (qty <= 0) return;

  if (resource === 'wood') {
    await tx
      .update(polises)
      .set({ wood: sql`${polises.wood} + ${qty}` })
      .where(eq(polises.id, polisId));
  } else if (resource === 'stone') {
    await tx
      .update(polises)
      .set({ stone: sql`${polises.stone} + ${qty}` })
      .where(eq(polises.id, polisId));
  } else if (resource === 'grain') {
    await tx
      .update(polises)
      .set({ grain: sql`${polises.grain} + ${qty}` })
      .where(eq(polises.id, polisId));
  } else {
    await tx
      .update(polises)
      .set({ gold: sql`${polises.gold} + ${qty}` })
      .where(eq(polises.id, polisId));
  }
}

export async function listMarketOffers(
  db: DelosDatabase,
  userId: string,
  now: Date = new Date()
) {
  await expireStaleMarketOffers(db, now);

  const [config, rows, npcUsageRow] = await Promise.all([
    db
      .select()
      .from(serverConfig)
      .where(eq(serverConfig.id, 'default'))
      .limit(1)
      .then((r) => r[0]),
    db
      .select({
        id: marketOffers.id,
        sellerUserId: marketOffers.sellerUserId,
        sellerUsername: users.username,
        sellerPolisId: marketOffers.sellerPolisId,
        offerResource: marketOffers.offerResource,
        offerAmount: marketOffers.offerAmount,
        requestResource: marketOffers.requestResource,
        requestAmount: marketOffers.requestAmount,
        status: marketOffers.status,
        createdAt: marketOffers.createdAt,
        expiresAt: marketOffers.expiresAt,
      })
      .from(marketOffers)
      .innerJoin(users, eq(marketOffers.sellerUserId, users.id))
      .where(eq(marketOffers.status, 'OPEN'))
      .orderBy(desc(marketOffers.createdAt))
      .limit(100),
    db
      .select()
      .from(marketNpcUsage)
      .where(
        and(
          eq(marketNpcUsage.userId, userId),
          eq(marketNpcUsage.dayKey, getUtcDayKey(now))
        )
      )
      .limit(1)
      .then((r) => r[0]),
  ]);

  return {
    config: {
      marketMinRatio: config?.marketMinRatio ?? 0.5,
      marketMaxRatio: config?.marketMaxRatio ?? 2.0,
      npcDailyCapPerMarketLevel: config?.npcDailyCapPerMarketLevel ?? 500,
      antiPushingMaxDailyGift: config?.antiPushingMaxDailyGift ?? 2000,
    },
    npcUsedToday: npcUsageRow?.amountUsed ?? 0,
    offers: rows.map((row) => ({
      id: row.id,
      sellerUserId: row.sellerUserId,
      sellerUsername: row.sellerUsername,
      sellerPolisId: row.sellerPolisId,
      offerResource: row.offerResource,
      offerAmount: row.offerAmount,
      requestResource: row.requestResource,
      requestAmount: row.requestAmount,
      ratio: Math.round((row.requestAmount / Math.max(1, row.offerAmount)) * 1000) / 1000,
      isOwnOffer: row.sellerUserId === userId,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    })),
  };
}

export async function createMarketOffer(
  db: DelosDatabase,
  userId: string,
  input: {
    sellerPolisId: string;
    offerResource: CoreResourceKey;
    offerAmount: number;
    requestResource: CoreResourceKey;
    requestAmount: number;
  },
  now: Date = new Date()
) {
  await expireStaleMarketOffers(db, now);
  await syncPolisState(input.sellerPolisId, { db, now });

  return withTransaction(db, async (tx) => {
    const [polis] = await tx
      .select()
      .from(polises)
      .where(and(eq(polises.id, input.sellerPolisId), eq(polises.userId, userId)))
      .limit(1);
    if (!polis) {
      throw new MarketActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
    }

    const [config, marketLevel] = await Promise.all([
      tx
        .select()
        .from(serverConfig)
        .where(eq(serverConfig.id, 'default'))
        .limit(1)
        .then((r) => r[0]),
      getPolisMarketLevel(tx, polis.id),
    ]);

    const validation = validateMarketOffer({
      offerResource: input.offerResource,
      offerAmount: input.offerAmount,
      requestResource: input.requestResource,
      requestAmount: input.requestAmount,
      marketLevel,
      polisEra: parseEra(polis.era),
      config: config ?? undefined,
    });
    if (!validation.ok) {
      throw new MarketActionError(400, validation.code, validation.message);
    }

    const deducted = await deductCoreResource(
      tx,
      polis.id,
      input.offerResource,
      input.offerAmount
    );
    if (!deducted) {
      throw new MarketActionError(
        409,
        'INSUFFICIENT_RESOURCES',
        `Insufficient ${input.offerResource} to place offer in escrow`
      );
    }

    const expiresAt = new Date(now.getTime() + MARKET_OFFER_TTL_MS);
    const [created] = await tx
      .insert(marketOffers)
      .values({
        id: crypto.randomUUID(),
        sellerUserId: userId,
        sellerPolisId: polis.id,
        offerResource: input.offerResource,
        offerAmount: input.offerAmount,
        requestResource: input.requestResource,
        requestAmount: input.requestAmount,
        status: 'OPEN',
        acceptedByUserId: null,
        acceptedPolisId: null,
        createdAt: now,
        expiresAt,
      })
      .returning();

    return {
      offer: {
        id: created.id,
        sellerUserId: created.sellerUserId,
        sellerPolisId: created.sellerPolisId,
        offerResource: created.offerResource,
        offerAmount: created.offerAmount,
        requestResource: created.requestResource,
        requestAmount: created.requestAmount,
        ratio: validation.ratio,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
      },
    };
  });
}

export async function cancelMarketOffer(
  db: DelosDatabase,
  userId: string,
  offerId: string,
  now: Date = new Date()
) {
  await expireStaleMarketOffers(db, now);

  return withTransaction(db, async (tx) => {
    const [offer] = await tx
      .select()
      .from(marketOffers)
      .where(eq(marketOffers.id, offerId))
      .limit(1);

    if (!offer) {
      throw new MarketActionError(404, 'OFFER_NOT_FOUND', 'Offer not found');
    }
    if (offer.sellerUserId !== userId) {
      throw new MarketActionError(
        403,
        'FORBIDDEN',
        'Only the seller can cancel this offer'
      );
    }
    if (offer.status !== 'OPEN') {
      throw new MarketActionError(
        409,
        'OFFER_NOT_OPEN',
        'Offer is no longer open'
      );
    }

    const claimed = await tx
      .update(marketOffers)
      .set({ status: 'CANCELLED' })
      .where(and(eq(marketOffers.id, offer.id), eq(marketOffers.status, 'OPEN')))
      .returning();
    if (claimed.length === 0) {
      throw new MarketActionError(
        409,
        'OFFER_NOT_OPEN',
        'Offer was already modified'
      );
    }

    await creditCoreResource(
      tx,
      offer.sellerPolisId,
      offer.offerResource as CoreResourceKey,
      offer.offerAmount
    );

    return {
      offerId: offer.id,
      status: 'CANCELLED' as const,
      refunded: {
        resource: offer.offerResource,
        amount: offer.offerAmount,
      },
    };
  });
}

export async function acceptMarketOffer(
  db: DelosDatabase,
  buyerUserId: string,
  offerId: string,
  buyerPolisId: string,
  now: Date = new Date()
) {
  await expireStaleMarketOffers(db, now);
  await syncPolisState(buyerPolisId, { db, now });

  return withTransaction(db, async (tx) => {
    const [offer] = await tx
      .select()
      .from(marketOffers)
      .where(eq(marketOffers.id, offerId))
      .limit(1);

    if (!offer || offer.status !== 'OPEN') {
      throw new MarketActionError(404, 'OFFER_NOT_FOUND', 'Open offer not found');
    }
    if (offer.sellerUserId === buyerUserId) {
      throw new MarketActionError(
        400,
        'SELF_TRADE_FORBIDDEN',
        'Cannot accept your own market offer'
      );
    }

    const [buyerPolis, sellerPolis, config] = await Promise.all([
      tx
        .select()
        .from(polises)
        .where(and(eq(polises.id, buyerPolisId), eq(polises.userId, buyerUserId)))
        .limit(1)
        .then((r) => r[0]),
      tx
        .select()
        .from(polises)
        .where(eq(polises.id, offer.sellerPolisId))
        .limit(1)
        .then((r) => r[0]),
      tx
        .select()
        .from(serverConfig)
        .where(eq(serverConfig.id, 'default'))
        .limit(1)
        .then((r) => r[0]),
    ]);

    if (!buyerPolis) {
      throw new MarketActionError(404, 'POLIS_NOT_FOUND', 'Buyer polis not found');
    }
    if (!sellerPolis) {
      throw new MarketActionError(
        404,
        'SELLER_POLIS_NOT_FOUND',
        'Seller polis no longer exists'
      );
    }

    const buyerMarketLevel = await getPolisMarketLevel(tx, buyerPolis.id);
    if (parseEra(buyerPolis.era) < 2 || buyerMarketLevel < 1) {
      throw new MarketActionError(
        400,
        'MARKET_BUILDING_REQUIRED',
        'Buyer polis requires Era II and Market level 1+'
      );
    }

    // Anti-pushing check on any net value imbalance from lower-point to higher-point player
    const dayKey = getUtcDayKey(now);
    const [buyerPts, sellerPts] = await Promise.all([
      getUserPointsSnapshot(tx, buyerUserId),
      getUserPointsSnapshot(tx, offer.sellerUserId),
    ]);
    const imbalanceToSeller = Math.max(0, offer.requestAmount - offer.offerAmount);
    const imbalanceToBuyer = Math.max(0, offer.offerAmount - offer.requestAmount);

    if (imbalanceToSeller > 0) {
      const sentToday = await getSentTodayValue(
        tx,
        buyerUserId,
        offer.sellerUserId,
        dayKey
      );
      const pushCheck = evaluateAntiPushing({
        senderPoints: buyerPts.total,
        receiverPoints: sellerPts.total,
        transferValue: imbalanceToSeller,
        sentTodayValue: sentToday,
        maxDailyGift: config?.antiPushingMaxDailyGift,
      });
      if (!pushCheck.allowed) {
        throw new MarketActionError(
          403,
          'ANTI_PUSHING_LIMIT',
          'Trade exceeds daily anti-pushing transfer allowance'
        );
      }
    } else if (imbalanceToBuyer > 0) {
      const sentToday = await getSentTodayValue(
        tx,
        offer.sellerUserId,
        buyerUserId,
        dayKey
      );
      const pushCheck = evaluateAntiPushing({
        senderPoints: sellerPts.total,
        receiverPoints: buyerPts.total,
        transferValue: imbalanceToBuyer,
        sentTodayValue: sentToday,
        maxDailyGift: config?.antiPushingMaxDailyGift,
      });
      if (!pushCheck.allowed) {
        throw new MarketActionError(
          403,
          'ANTI_PUSHING_LIMIT',
          'Trade exceeds daily anti-pushing transfer allowance'
        );
      }
    }

    // Atomically claim offer and deduct buyer's requested resource
    const claimed = await tx
      .update(marketOffers)
      .set({
        status: 'ACCEPTED',
        acceptedByUserId: buyerUserId,
        acceptedPolisId: buyerPolis.id,
      })
      .where(and(eq(marketOffers.id, offer.id), eq(marketOffers.status, 'OPEN')))
      .returning();

    if (claimed.length === 0) {
      throw new MarketActionError(
        409,
        'OFFER_NOT_OPEN',
        'Offer was already accepted or cancelled'
      );
    }

    const deducted = await deductCoreResource(
      tx,
      buyerPolis.id,
      offer.requestResource as CoreResourceKey,
      offer.requestAmount
    );
    if (!deducted) {
      throw new MarketActionError(
        409,
        'INSUFFICIENT_RESOURCES',
        `Insufficient ${offer.requestResource} to accept this offer`
      );
    }

    // Record net push imbalance in transfer ledger
    if (imbalanceToSeller > 0) {
      await tx.insert(transferLedger).values({
        id: crypto.randomUUID(),
        senderUserId: buyerUserId,
        receiverUserId: offer.sellerUserId,
        dayKey,
        amountValue: imbalanceToSeller,
        createdAt: now,
      });
    } else if (imbalanceToBuyer > 0) {
      await tx.insert(transferLedger).values({
        id: crypto.randomUUID(),
        senderUserId: offer.sellerUserId,
        receiverUserId: buyerUserId,
        dayKey,
        amountValue: imbalanceToBuyer,
        createdAt: now,
      });
    }

    const transit = computeMerchantConvoyDurationSeconds({
      originRealm: sellerPolis.realm,
      targetRealm: buyerPolis.realm,
      origin: { q: sellerPolis.q, r: sellerPolis.r },
      target: { q: buyerPolis.q, r: buyerPolis.r },
      fleetSpeed: config?.fleetSpeed ?? 1,
    });
    const arrivesAt = new Date(now.getTime() + transit.durationSeconds * 1000);
    const returnAt = new Date(arrivesAt.getTime() + transit.durationSeconds * 1000);

    // Dispatch merchant convoy from seller -> buyer (escrowed goods)
    const sellerCargo = {
      wood: offer.offerResource === 'wood' ? offer.offerAmount : 0,
      stone: offer.offerResource === 'stone' ? offer.offerAmount : 0,
      grain: offer.offerResource === 'grain' ? offer.offerAmount : 0,
      gold: offer.offerResource === 'gold' ? offer.offerAmount : 0,
      relics: 0,
      ambrosia: 0,
    };
    const buyerCargo = {
      wood: offer.requestResource === 'wood' ? offer.requestAmount : 0,
      stone: offer.requestResource === 'stone' ? offer.requestAmount : 0,
      grain: offer.requestResource === 'grain' ? offer.requestAmount : 0,
      gold: offer.requestResource === 'gold' ? offer.requestAmount : 0,
      relics: 0,
      ambrosia: 0,
    };

    const [toBuyerExp] = await tx
      .insert(expeditions)
      .values({
        id: crypto.randomUUID(),
        userId: offer.sellerUserId,
        originPolisId: sellerPolis.id,
        originRealm: sellerPolis.realm,
        targetRealm: buyerPolis.realm,
        targetQ: buyerPolis.q,
        targetR: buyerPolis.r,
        targetType: 'polis',
        targetId: buyerPolis.id,
        missionType: 'TRADE',
        doctrine: 'SWIFT_RAID',
        isNaval: transit.isCrossRealm,
        pathJson: JSON.stringify([
          { q: sellerPolis.q, r: sellerPolis.r },
          { q: buyerPolis.q, r: buyerPolis.r },
        ]),
        departedAt: now,
        arrivesAt,
        returnAt,
        unitsJson: '{}',
        cargoJson: JSON.stringify(sellerCargo),
        grainSpent: 0,
        status: 'OUTBOUND',
        createdAt: now,
      })
      .returning();

    const [toSellerExp] = await tx
      .insert(expeditions)
      .values({
        id: crypto.randomUUID(),
        userId: buyerUserId,
        originPolisId: buyerPolis.id,
        originRealm: buyerPolis.realm,
        targetRealm: sellerPolis.realm,
        targetQ: sellerPolis.q,
        targetR: sellerPolis.r,
        targetType: 'polis',
        targetId: sellerPolis.id,
        missionType: 'TRADE',
        doctrine: 'SWIFT_RAID',
        isNaval: transit.isCrossRealm,
        pathJson: JSON.stringify([
          { q: buyerPolis.q, r: buyerPolis.r },
          { q: sellerPolis.q, r: sellerPolis.r },
        ]),
        departedAt: now,
        arrivesAt,
        returnAt,
        unitsJson: '{}',
        cargoJson: JSON.stringify(buyerCargo),
        grainSpent: 0,
        status: 'OUTBOUND',
        createdAt: now,
      })
      .returning();

    return {
      offerId: offer.id,
      status: 'ACCEPTED' as const,
      arrivesAt: arrivesAt.toISOString(),
      durationSeconds: transit.durationSeconds,
      convoys: {
        toBuyerExpeditionId: toBuyerExp.id,
        toSellerExpeditionId: toSellerExp.id,
      },
    };
  });
}

export async function executeNpcMarketExchange(
  db: DelosDatabase,
  userId: string,
  input: {
    polisId: string;
    giveResource: CoreResourceKey;
    giveAmount: number;
    receiveResource: CoreResourceKey;
    rate?: number;
  },
  now: Date = new Date()
) {
  await syncPolisState(input.polisId, { db, now });
  const dayKey = getUtcDayKey(now);

  return withTransaction(db, async (tx) => {
    const [polis] = await tx
      .select()
      .from(polises)
      .where(and(eq(polises.id, input.polisId), eq(polises.userId, userId)))
      .limit(1);
    if (!polis) {
      throw new MarketActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
    }

    const [config, marketLevel, usageRow] = await Promise.all([
      tx
        .select()
        .from(serverConfig)
        .where(eq(serverConfig.id, 'default'))
        .limit(1)
        .then((r) => r[0]),
      getPolisMarketLevel(tx, polis.id),
      tx
        .select()
        .from(marketNpcUsage)
        .where(
          and(
            eq(marketNpcUsage.userId, userId),
            eq(marketNpcUsage.dayKey, dayKey)
          )
        )
        .limit(1)
        .then((r) => r[0]),
    ]);

    const swap = computeNpcExchange({
      giveResource: input.giveResource,
      giveAmount: input.giveAmount,
      receiveResource: input.receiveResource,
      marketLevel,
      polisEra: parseEra(polis.era),
      alreadyUsedToday: usageRow?.amountUsed ?? 0,
      dailyCapPerMarketLevel: config?.npcDailyCapPerMarketLevel,
      rate: input.rate,
    });

    if (!swap.ok) {
      throw new MarketActionError(
        swap.code === 'NPC_DAILY_CAP_EXCEEDED' ? 429 : 400,
        swap.code,
        swap.message
      );
    }

    const deducted = await deductCoreResource(
      tx,
      polis.id,
      swap.giveResource,
      swap.giveAmount
    );
    if (!deducted) {
      throw new MarketActionError(
        409,
        'INSUFFICIENT_RESOURCES',
        `Insufficient ${swap.giveResource}`
      );
    }

    await creditCoreResource(tx, polis.id, swap.receiveResource, swap.receiveAmount);

    if (usageRow) {
      await tx
        .update(marketNpcUsage)
        .set({ amountUsed: swap.usedAfter })
        .where(eq(marketNpcUsage.id, usageRow.id));
    } else {
      await tx
        .insert(marketNpcUsage)
        .values({
          id: crypto.randomUUID(),
          userId,
          dayKey,
          amountUsed: swap.giveAmount,
        })
        .onConflictDoUpdate({
          target: [marketNpcUsage.userId, marketNpcUsage.dayKey],
          set: { amountUsed: sql`${marketNpcUsage.amountUsed} + ${swap.giveAmount}` },
        });
    }

    return swap;
  });
}

export async function dispatchMarketTransport(
  db: DelosDatabase,
  senderUserId: string,
  input: {
    originPolisId: string;
    targetPolisId: string;
    cargo: {
      wood?: number;
      stone?: number;
      grain?: number;
      gold?: number;
    };
  },
  now: Date = new Date()
) {
  const wood = Math.max(0, Math.floor(input.cargo.wood ?? 0));
  const stone = Math.max(0, Math.floor(input.cargo.stone ?? 0));
  const grain = Math.max(0, Math.floor(input.cargo.grain ?? 0));
  const gold = Math.max(0, Math.floor(input.cargo.gold ?? 0));
  const totalValue = wood + stone + grain + gold;

  if (totalValue <= 0) {
    throw new MarketActionError(
      400,
      'EMPTY_CARGO',
      'Transport must carry at least 1 resource'
    );
  }
  if (input.originPolisId === input.targetPolisId) {
    throw new MarketActionError(
      400,
      'SAME_POLIS',
      'Cannot transport resources to the same polis'
    );
  }

  await syncPolisState(input.originPolisId, { db, now });

  return withTransaction(db, async (tx) => {
    const [originPolis, targetPolis, config] = await Promise.all([
      tx
        .select()
        .from(polises)
        .where(
          and(
            eq(polises.id, input.originPolisId),
            eq(polises.userId, senderUserId)
          )
        )
        .limit(1)
        .then((r) => r[0]),
      tx
        .select()
        .from(polises)
        .where(eq(polises.id, input.targetPolisId))
        .limit(1)
        .then((r) => r[0]),
      tx
        .select()
        .from(serverConfig)
        .where(eq(serverConfig.id, 'default'))
        .limit(1)
        .then((r) => r[0]),
    ]);

    if (!originPolis) {
      throw new MarketActionError(404, 'ORIGIN_POLIS_NOT_FOUND', 'Origin polis not found');
    }
    if (!targetPolis) {
      throw new MarketActionError(404, 'TARGET_POLIS_NOT_FOUND', 'Target polis not found');
    }

    const originMarketLevel = await getPolisMarketLevel(tx, originPolis.id);
    if (parseEra(originPolis.era) < 2 || originMarketLevel < 1) {
      throw new MarketActionError(
        400,
        'MARKET_BUILDING_REQUIRED',
        'Market level 1+ (Era II+) is required to dispatch merchant convoys'
      );
    }

    const isGiftToOtherPlayer = targetPolis.userId !== senderUserId;
    const dayKey = getUtcDayKey(now);

    if (isGiftToOtherPlayer) {
      const [senderPts, receiverPts, sentToday] = await Promise.all([
        getUserPointsSnapshot(tx, senderUserId),
        getUserPointsSnapshot(tx, targetPolis.userId),
        getSentTodayValue(tx, senderUserId, targetPolis.userId, dayKey),
      ]);

      const pushCheck = evaluateAntiPushing({
        senderPoints: senderPts.total,
        receiverPoints: receiverPts.total,
        transferValue: totalValue,
        sentTodayValue: sentToday,
        maxDailyGift: config?.antiPushingMaxDailyGift,
      });

      if (!pushCheck.allowed) {
        throw new MarketActionError(
          403,
          'ANTI_PUSHING_LIMIT',
          `Transfer exceeds daily anti-pushing gift limit (${pushCheck.remainingDailyAllowance}/${pushCheck.maxDailyGift} remaining)`
        );
      }
    }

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
          eq(polises.id, originPolis.id),
          gte(polises.wood, wood),
          gte(polises.stone, stone),
          gte(polises.grain, grain),
          gte(polises.gold, gold)
        )
      )
      .returning();

    if (deducted.length === 0) {
      throw new MarketActionError(
        409,
        'INSUFFICIENT_RESOURCES',
        'Insufficient resources for transport convoy'
      );
    }

    if (isGiftToOtherPlayer) {
      await tx.insert(transferLedger).values({
        id: crypto.randomUUID(),
        senderUserId,
        receiverUserId: targetPolis.userId,
        dayKey,
        amountValue: totalValue,
        createdAt: now,
      });
    }

    const transit = computeMerchantConvoyDurationSeconds({
      originRealm: originPolis.realm,
      targetRealm: targetPolis.realm,
      origin: { q: originPolis.q, r: originPolis.r },
      target: { q: targetPolis.q, r: targetPolis.r },
      fleetSpeed: config?.fleetSpeed ?? 1,
    });
    const arrivesAt = new Date(now.getTime() + transit.durationSeconds * 1000);
    const returnAt = new Date(arrivesAt.getTime() + transit.durationSeconds * 1000);

    const [convoy] = await tx
      .insert(expeditions)
      .values({
        id: crypto.randomUUID(),
        userId: senderUserId,
        originPolisId: originPolis.id,
        originRealm: originPolis.realm,
        targetRealm: targetPolis.realm,
        targetQ: targetPolis.q,
        targetR: targetPolis.r,
        targetType: 'polis',
        targetId: targetPolis.id,
        missionType: 'TRANSPORT',
        doctrine: 'SWIFT_RAID',
        isNaval: transit.isCrossRealm,
        pathJson: JSON.stringify([
          { q: originPolis.q, r: originPolis.r },
          { q: targetPolis.q, r: targetPolis.r },
        ]),
        departedAt: now,
        arrivesAt,
        returnAt,
        unitsJson: '{}',
        cargoJson: JSON.stringify({ wood, stone, grain, gold, relics: 0, ambrosia: 0 }),
        grainSpent: 0,
        status: 'OUTBOUND',
        createdAt: now,
      })
      .returning();

    return {
      expeditionId: convoy.id,
      arrivesAt: arrivesAt.toISOString(),
      returnAt: returnAt.toISOString(),
      durationSeconds: transit.durationSeconds,
      cargo: { wood, stone, grain, gold },
      isGift: isGiftToOtherPlayer,
    };
  });
}
