import { describe, expect, it } from 'vitest';
import {
  computeMerchantConvoyDurationSeconds,
  computeNpcExchange,
  evaluateAntiPushing,
  getUtcDayKey,
  validateMarketOffer,
} from '../market';

describe('market pure engine rules', () => {
  it('enforces Era II+, MARKET building, distinct resources, and ratio bounds', () => {
    expect(
      validateMarketOffer({
        offerResource: 'wood',
        offerAmount: 100,
        requestResource: 'stone',
        requestAmount: 100,
        marketLevel: 1,
        polisEra: 1,
      })
    ).toMatchObject({ ok: false, code: 'MARKET_ERA_REQUIRED' });

    expect(
      validateMarketOffer({
        offerResource: 'wood',
        offerAmount: 100,
        requestResource: 'stone',
        requestAmount: 100,
        marketLevel: 0,
        polisEra: 2,
      })
    ).toMatchObject({ ok: false, code: 'MARKET_BUILDING_REQUIRED' });

    expect(
      validateMarketOffer({
        offerResource: 'wood',
        offerAmount: 100,
        requestResource: 'wood',
        requestAmount: 100,
        marketLevel: 1,
        polisEra: 2,
      })
    ).toMatchObject({ ok: false, code: 'SAME_RESOURCE_TRADE' });

    // Ratio too low (0.2 < 0.5)
    expect(
      validateMarketOffer({
        offerResource: 'wood',
        offerAmount: 100,
        requestResource: 'gold',
        requestAmount: 20,
        marketLevel: 1,
        polisEra: 2,
        config: { marketMinRatio: 0.5, marketMaxRatio: 2.0 },
      })
    ).toMatchObject({ ok: false, code: 'INVALID_RATIO' });

    // Ratio too high (3.0 > 2.0)
    expect(
      validateMarketOffer({
        offerResource: 'wood',
        offerAmount: 100,
        requestResource: 'gold',
        requestAmount: 300,
        marketLevel: 1,
        polisEra: 2,
        config: { marketMinRatio: 0.5, marketMaxRatio: 2.0 },
      })
    ).toMatchObject({ ok: false, code: 'INVALID_RATIO' });

    // Boundary values allowed
    expect(
      validateMarketOffer({
        offerResource: 'wood',
        offerAmount: 100,
        requestResource: 'stone',
        requestAmount: 50,
        marketLevel: 1,
        polisEra: 2,
      })
    ).toMatchObject({ ok: true, ratio: 0.5 });

    expect(
      validateMarketOffer({
        offerResource: 'wood',
        offerAmount: 100,
        requestResource: 'gold',
        requestAmount: 200,
        marketLevel: 1,
        polisEra: 2,
      })
    ).toMatchObject({ ok: true, ratio: 2 });
  });

  it('computes unfavorable NPC exchange rate and daily cap per MARKET level', () => {
    const okSwap = computeNpcExchange({
      giveResource: 'wood',
      giveAmount: 500,
      receiveResource: 'gold',
      marketLevel: 2,
      polisEra: 2,
      alreadyUsedToday: 200,
      dailyCapPerMarketLevel: 500,
      rate: 2.5,
    });
    expect(okSwap.ok).toBe(true);
    if (okSwap.ok) {
      expect(okSwap.receiveAmount).toBe(200);
      expect(okSwap.dailyCap).toBe(1000);
      expect(okSwap.usedAfter).toBe(700);
      expect(okSwap.remainingAfter).toBe(300);
    }

    const capped = computeNpcExchange({
      giveResource: 'wood',
      giveAmount: 400,
      receiveResource: 'gold',
      marketLevel: 2,
      polisEra: 2,
      alreadyUsedToday: 700,
      dailyCapPerMarketLevel: 500,
    });
    expect(capped).toMatchObject({ ok: false, code: 'NPC_DAILY_CAP_EXCEEDED' });

    const rate3 = computeNpcExchange({
      giveResource: 'grain',
      giveAmount: 300,
      receiveResource: 'stone',
      marketLevel: 1,
      polisEra: 2,
      alreadyUsedToday: 0,
      rate: 3.0,
    });
    expect(rate3.ok).toBe(true);
    if (rate3.ok) {
      expect(rate3.receiveAmount).toBe(100);
    }
  });

  it('enforces anti-pushing limits from lower-point to higher-point accounts', () => {
    // Higher -> lower gift is always permitted (helping newer player)
    const downward = evaluateAntiPushing({
      senderPoints: 5000,
      receiverPoints: 200,
      transferValue: 10000,
      sentTodayValue: 0,
      maxDailyGift: 2000,
    });
    expect(downward.allowed).toBe(true);
    expect(downward.isPushDirection).toBe(false);

    // Lower -> higher within cap allowed
    const upwardOk = evaluateAntiPushing({
      senderPoints: 200,
      receiverPoints: 5000,
      transferValue: 1500,
      sentTodayValue: 400,
      maxDailyGift: 2000,
    });
    expect(upwardOk.allowed).toBe(true);
    expect(upwardOk.isPushDirection).toBe(true);
    expect(upwardOk.remainingDailyAllowance).toBe(100);

    // Lower -> higher exceeding cap blocked
    const upwardBlocked = evaluateAntiPushing({
      senderPoints: 200,
      receiverPoints: 5000,
      transferValue: 1601,
      sentTodayValue: 400,
      maxDailyGift: 2000,
    });
    expect(upwardBlocked.allowed).toBe(false);
    expect(upwardBlocked.reason).toBe('ANTI_PUSHING_LIMIT');
  });

  it('formats UTC day keys and computes merchant convoy durations', () => {
    expect(getUtcDayKey(new Date('2026-12-05T23:59:59Z'))).toBe('2026-12-05');

    const local = computeMerchantConvoyDurationSeconds({
      originRealm: 'OLYMPUS',
      targetRealm: 'OLYMPUS',
      origin: { q: 2, r: 2 },
      target: { q: 5, r: 2 },
      fleetSpeed: 1,
    });
    const cross = computeMerchantConvoyDurationSeconds({
      originRealm: 'OLYMPUS',
      targetRealm: 'ATLANTIS',
      origin: { q: 2, r: 2 },
      target: { q: 5, r: 2 },
      fleetSpeed: 1,
    });
    expect(cross.isCrossRealm).toBe(true);
    expect(cross.durationSeconds).toBeGreaterThan(local.durationSeconds);
  });
});
