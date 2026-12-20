import { hexDistance, type HexTile } from './map-generator';
import { INTER_REALM_DISTANCE_BONUS, type AxialPoint } from './pathfinding';
import {
  CoreResourceKeySchema,
  type CoreResourceKey,
  type EraNumber,
  type RealmId,
} from './registries';

export { CoreResourceKeySchema };

export const MARKET_OFFER_TTL_MS = 24 * 60 * 60 * 1000;
export const NPC_DEFAULT_EXCHANGE_RATE = 2.5;
export const NPC_MAX_EXCHANGE_RATE = 3.0;
export const MERCHANT_CONVOY_BASE_SECONDS_PER_HEX = 60;

export type MarketConfig = {
  marketMinRatio: number;
  marketMaxRatio: number;
  npcDailyCapPerMarketLevel: number;
  antiPushingMaxDailyGift: number;
};

export const DEFAULT_MARKET_CONFIG: MarketConfig = {
  marketMinRatio: 0.5,
  marketMaxRatio: 2.0,
  npcDailyCapPerMarketLevel: 500,
  antiPushingMaxDailyGift: 2000,
};

export function getUtcDayKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export type MarketOfferValidationResult =
  | { ok: true; ratio: number }
  | { ok: false; code: string; message: string; ratio?: number };

export function validateMarketOffer(params: {
  offerResource: CoreResourceKey;
  offerAmount: number;
  requestResource: CoreResourceKey;
  requestAmount: number;
  marketLevel: number;
  polisEra: EraNumber;
  config?: Partial<MarketConfig>;
}): MarketOfferValidationResult {
  const minRatio = params.config?.marketMinRatio ?? DEFAULT_MARKET_CONFIG.marketMinRatio;
  const maxRatio = params.config?.marketMaxRatio ?? DEFAULT_MARKET_CONFIG.marketMaxRatio;

  if (params.polisEra < 2) {
    return {
      ok: false,
      code: 'MARKET_ERA_REQUIRED',
      message: 'Market requires Era II or higher',
    };
  }
  if (params.marketLevel < 1) {
    return {
      ok: false,
      code: 'MARKET_BUILDING_REQUIRED',
      message: 'Build a Market (level 1+) to trade',
    };
  }
  if (params.offerResource === params.requestResource) {
    return {
      ok: false,
      code: 'SAME_RESOURCE_TRADE',
      message: 'Cannot trade a resource for itself',
    };
  }
  if (
    !Number.isInteger(params.offerAmount) ||
    !Number.isInteger(params.requestAmount) ||
    params.offerAmount <= 0 ||
    params.requestAmount <= 0
  ) {
    return {
      ok: false,
      code: 'INVALID_AMOUNT',
      message: 'Trade amounts must be positive integers',
    };
  }

  const ratio = params.requestAmount / params.offerAmount;
  if (ratio < minRatio - 1e-9 || ratio > maxRatio + 1e-9) {
    return {
      ok: false,
      code: 'INVALID_RATIO',
      message: `Trade ratio ${ratio.toFixed(2)} is outside allowed bounds [${minRatio}, ${maxRatio}]`,
      ratio,
    };
  }

  return { ok: true, ratio: Math.round(ratio * 10000) / 10000 };
}

export type NpcExchangeResult =
  | {
      ok: true;
      giveResource: CoreResourceKey;
      giveAmount: number;
      receiveResource: CoreResourceKey;
      receiveAmount: number;
      rate: number;
      dailyCap: number;
      usedAfter: number;
      remainingAfter: number;
    }
  | {
      ok: false;
      code: string;
      message: string;
      dailyCap?: number;
      remaining?: number;
    };

/**
 * Computes an emergency NPC merchant swap at an unfavorable fixed rate (default 2.5:1)
 * bounded by the player's daily cap (MARKET level * npcDailyCapPerMarketLevel).
 */
export function computeNpcExchange(params: {
  giveResource: CoreResourceKey;
  giveAmount: number;
  receiveResource: CoreResourceKey;
  marketLevel: number;
  polisEra: EraNumber;
  alreadyUsedToday: number;
  dailyCapPerMarketLevel?: number;
  rate?: number;
}): NpcExchangeResult {
  if (params.polisEra < 2) {
    return {
      ok: false,
      code: 'MARKET_ERA_REQUIRED',
      message: 'NPC Merchant requires Era II or higher',
    };
  }
  if (params.marketLevel < 1) {
    return {
      ok: false,
      code: 'MARKET_BUILDING_REQUIRED',
      message: 'Build a Market (level 1+) to use the NPC Merchant',
    };
  }
  if (params.giveResource === params.receiveResource) {
    return {
      ok: false,
      code: 'SAME_RESOURCE_TRADE',
      message: 'Cannot exchange a resource for itself',
    };
  }

  const rate = Math.max(
    NPC_DEFAULT_EXCHANGE_RATE,
    Math.min(NPC_MAX_EXCHANGE_RATE, params.rate ?? NPC_DEFAULT_EXCHANGE_RATE)
  );
  const capPerLevel = Math.max(
    1,
    Math.floor(
      params.dailyCapPerMarketLevel ??
        DEFAULT_MARKET_CONFIG.npcDailyCapPerMarketLevel
    )
  );
  const dailyCap = params.marketLevel * capPerLevel;
  const usedToday = Math.max(0, Math.floor(params.alreadyUsedToday));
  const remaining = Math.max(0, dailyCap - usedToday);

  const giveAmount = Math.floor(params.giveAmount);
  if (!Number.isFinite(giveAmount) || giveAmount <= 0) {
    return {
      ok: false,
      code: 'INVALID_AMOUNT',
      message: 'Amount must be a positive integer',
      dailyCap,
      remaining,
    };
  }

  const receiveAmount = Math.floor(giveAmount / rate);
  if (receiveAmount <= 0) {
    return {
      ok: false,
      code: 'AMOUNT_TOO_SMALL',
      message: `Minimum ${Math.ceil(rate)} ${params.giveResource} required at ${rate}:1 rate`,
      dailyCap,
      remaining,
    };
  }

  if (giveAmount > remaining) {
    return {
      ok: false,
      code: 'NPC_DAILY_CAP_EXCEEDED',
      message: `Exceeds daily NPC exchange cap (${remaining}/${dailyCap} remaining)`,
      dailyCap,
      remaining,
    };
  }

  return {
    ok: true,
    giveResource: params.giveResource,
    giveAmount,
    receiveResource: params.receiveResource,
    receiveAmount,
    rate,
    dailyCap,
    usedAfter: usedToday + giveAmount,
    remainingAfter: remaining - giveAmount,
  };
}

export type AntiPushingResult = {
  allowed: boolean;
  isPushDirection: boolean;
  maxDailyGift: number;
  sentTodayValue: number;
  transferValue: number;
  remainingDailyAllowance: number;
  reason: 'ANTI_PUSHING_LIMIT' | null;
};

/**
 * Enforces anti-pushing rules: prevents excessive free/one-sided transfers
 * from lower-point accounts to higher-point accounts within a single UTC day.
 */
export function evaluateAntiPushing(params: {
  senderPoints: number;
  receiverPoints: number;
  transferValue: number;
  sentTodayValue: number;
  maxDailyGift?: number;
}): AntiPushingResult {
  const maxDailyGift = Math.max(
    0,
    Math.floor(params.maxDailyGift ?? DEFAULT_MARKET_CONFIG.antiPushingMaxDailyGift)
  );
  const transferValue = Math.max(0, Math.floor(params.transferValue));
  const sentTodayValue = Math.max(0, Math.floor(params.sentTodayValue));
  const isPushDirection = params.receiverPoints > params.senderPoints;

  if (!isPushDirection || transferValue === 0) {
    return {
      allowed: true,
      isPushDirection,
      maxDailyGift,
      sentTodayValue,
      transferValue,
      remainingDailyAllowance: isPushDirection
        ? Math.max(0, maxDailyGift - sentTodayValue)
        : Number.POSITIVE_INFINITY,
      reason: null,
    };
  }

  const remaining = Math.max(0, maxDailyGift - sentTodayValue);
  const allowed = sentTodayValue + transferValue <= maxDailyGift;

  return {
    allowed,
    isPushDirection: true,
    maxDailyGift,
    sentTodayValue,
    transferValue,
    remainingDailyAllowance: allowed ? remaining - transferValue : remaining,
    reason: allowed ? null : 'ANTI_PUSHING_LIMIT',
  };
}

export function computeMerchantConvoyDurationSeconds(params: {
  originRealm: RealmId;
  targetRealm: RealmId;
  origin: AxialPoint;
  target: AxialPoint;
  fleetSpeed: number;
  grid?: HexTile[];
}): { distance: number; durationSeconds: number; isCrossRealm: boolean } {
  const isCrossRealm = params.originRealm !== params.targetRealm;
  const rawDist = hexDistance(params.origin, params.target);
  const distance = Math.max(
    1,
    rawDist + (isCrossRealm ? INTER_REALM_DISTANCE_BONUS : 0)
  );
  const speed = Math.max(0.25, params.fleetSpeed);
  const durationSeconds = Math.max(
    10,
    Math.round((distance * MERCHANT_CONVOY_BASE_SECONDS_PER_HEX) / speed)
  );

  return { distance, durationSeconds, isCrossRealm };
}
