'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Ban,
  Coins,
  Lock,
  Package,
  RefreshCw,
  Scale,
  Ship,
  Truck,
} from 'lucide-react';
import type { RealmType } from '@/db/schema';
import type { CoreResourceKey } from '@/lib/game/constants';
import {
  DEFAULT_MARKET_CONFIG,
  NPC_DEFAULT_EXCHANGE_RATE,
} from '@/lib/game/market';
import { REALM_IDS } from '@/lib/game/registries';
import {
  Badge,
  Button,
  Gauge,
  ResourceIcon,
  Surface,
  Tabs,
  TextInput,
} from '@/components/ds';
import { usePolis } from './PolisProvider';
import type { MapApiResponse, MapPolisView } from './military-types';

type MarketTabId = 'exchange' | 'transport' | 'npc' | 'convoys';

type MarketOfferView = {
  id: string;
  sellerUserId: string;
  sellerUsername: string;
  sellerPolisId: string;
  offerResource: CoreResourceKey;
  offerAmount: number;
  requestResource: CoreResourceKey;
  requestAmount: number;
  ratio: number;
  isOwnOffer: boolean;
  status: string;
  createdAt: string;
  expiresAt: string;
};

type MarketListResponse = {
  config: {
    marketMinRatio: number;
    marketMaxRatio: number;
    npcDailyCapPerMarketLevel: number;
    antiPushingMaxDailyGift: number;
  };
  npcUsedToday: number;
  offers: MarketOfferView[];
};

const CORE_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

function fmtCountdown(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

export function MarketCockpit() {
  const tMkt = useTranslations('market');
  const tRes = useTranslations('resources');
  const tRealms = useTranslations('realms');
  const tMil = useTranslations('military');
  const tCommon = useTranslations('common');

  const {
    snapshot,
    allPolises,
    liveResources,
    expeditions,
    nowMs,
    refreshSnapshot,
    refreshExpeditions,
    recallExpedition,
    pushToast,
  } = usePolis();

  const [tab, setTab] = useState<MarketTabId>('exchange');
  const [marketData, setMarketData] = useState<MarketListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create Offer form
  const [offerResource, setOfferResource] = useState<CoreResourceKey>('wood');
  const [offerAmount, setOfferAmount] = useState(200);
  const [requestResource, setRequestResource] = useState<CoreResourceKey>('stone');
  const [requestAmount, setRequestAmount] = useState(200);

  // Transport / Gift form
  const [transportMode, setTransportMode] = useState<'own' | 'other'>('own');
  const [targetRealm, setTargetRealm] = useState<RealmType>(snapshot.realm);
  const [realmPolises, setRealmPolises] = useState<MapPolisView[]>([]);
  const [targetPolisId, setTargetPolisId] = useState('');
  const [cargo, setCargo] = useState<Record<CoreResourceKey, number>>({
    wood: 0,
    stone: 0,
    grain: 0,
    gold: 0,
  });

  // NPC Merchant form
  const [npcGiveResource, setNpcGiveResource] = useState<CoreResourceKey>('wood');
  const [npcGiveAmount, setNpcGiveAmount] = useState(250);
  const [npcReceiveResource, setNpcReceiveResource] =
    useState<CoreResourceKey>('gold');

  const marketLevel =
    snapshot.buildings.find((b) => b.type === 'MARKET')?.level ?? 0;
  const meetsRequirement = snapshot.era >= 2 && marketLevel >= 1;

  const config = marketData?.config ?? DEFAULT_MARKET_CONFIG;
  const npcDailyCap = marketLevel * config.npcDailyCapPerMarketLevel;
  const npcUsedToday = marketData?.npcUsedToday ?? 0;
  const npcRemaining = Math.max(0, npcDailyCap - npcUsedToday);

  const otherOwnPolises = useMemo(
    () => allPolises.filter((p) => p.id !== snapshot.id),
    [allPolises, snapshot.id]
  );

  const otherPlayerPolises = useMemo(
    () => realmPolises.filter((p) => !p.isOwn),
    [realmPolises]
  );

  const activeConvoys = useMemo(
    () =>
      expeditions
        .filter(
          (e) =>
            (e.missionType === 'TRADE' || e.missionType === 'TRANSPORT') &&
            (e.status === 'OUTBOUND' ||
              e.status === 'RETURNING' ||
              e.status === 'RECALLED')
        )
        .sort(
          (a, b) =>
            new Date(a.arrivesAt).getTime() - new Date(b.arrivesAt).getTime()
        ),
    [expeditions]
  );

  const resolveError = useCallback(
    (payload: { code?: string; error?: string } | null | undefined) => {
      if (payload?.code && tMkt.has(`errors.${payload.code}`)) {
        return tMkt(`errors.${payload.code}`);
      }
      return payload?.error || tMkt('errors.GENERIC');
    },
    [tMkt]
  );

  const loadMarket = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/market/offers', { cache: 'no-store' });
      if (!res.ok) {
        setErrorMsg(tMkt('errors.GENERIC'));
        return;
      }
      const data = (await res.json()) as MarketListResponse;
      setMarketData(data);
    } catch {
      setErrorMsg(tMkt('errors.GENERIC'));
    } finally {
      setLoading(false);
    }
  }, [tMkt]);

  useEffect(() => {
    let active = true;
    fetch('/api/market/offers', { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(tMkt('errors.GENERIC'));
          setLoading(false);
          return;
        }
        const data = (await res.json()) as MarketListResponse;
        if (!active) return;
        setMarketData(data);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg(tMkt('errors.GENERIC'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tMkt]);

  useEffect(() => {
    if (transportMode !== 'other') return;
    let active = true;
    fetch(`/api/map?realm=${encodeURIComponent(targetRealm)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as MapApiResponse;
        if (!active) return;
        setRealmPolises(data.polises ?? []);
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, [targetRealm, transportMode]);

  const draftRatio =
    offerAmount > 0 ? Math.round((requestAmount / offerAmount) * 100) / 100 : 0;
  const draftRatioValid =
    offerResource !== requestResource &&
    offerAmount > 0 &&
    requestAmount > 0 &&
    draftRatio >= config.marketMinRatio - 1e-9 &&
    draftRatio <= config.marketMaxRatio + 1e-9;

  const npcPreviewReceive =
    npcGiveAmount > 0 && npcGiveResource !== npcReceiveResource
      ? Math.floor(npcGiveAmount / NPC_DEFAULT_EXCHANGE_RATE)
      : 0;

  const totalCargo = cargo.wood + cargo.stone + cargo.grain + cargo.gold;

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !meetsRequirement) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/market/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sellerPolisId: snapshot.id,
          offerResource,
          offerAmount: Math.floor(offerAmount),
          requestResource,
          requestAmount: Math.floor(requestAmount),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tMkt('toasts.offerCreated'), 'success');
      await Promise.all([loadMarket(), refreshSnapshot()]);
    } catch {
      setErrorMsg(tMkt('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptOffer = async (offerId: string) => {
    if (busy || !meetsRequirement) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/market/offers/${encodeURIComponent(offerId)}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ buyerPolisId: snapshot.id }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tMkt('toasts.offerAccepted'), 'success');
      await Promise.all([loadMarket(), refreshSnapshot(), refreshExpeditions()]);
    } catch {
      setErrorMsg(tMkt('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelOffer = async (offerId: string) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/market/offers/${encodeURIComponent(offerId)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tMkt('toasts.offerCancelled'), 'info');
      await Promise.all([loadMarket(), refreshSnapshot()]);
    } catch {
      setErrorMsg(tMkt('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleTransport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !meetsRequirement || !targetPolisId || totalCargo <= 0) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/market/transport', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originPolisId: snapshot.id,
          targetPolisId,
          cargo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(
        data.isGift
          ? tMkt('toasts.giftDispatched')
          : tMkt('toasts.transportDispatched'),
        'success'
      );
      setCargo({ wood: 0, stone: 0, grain: 0, gold: 0 });
      await Promise.all([refreshSnapshot(), refreshExpeditions()]);
    } catch {
      setErrorMsg(tMkt('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleNpcSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !meetsRequirement) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/market/npc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          polisId: snapshot.id,
          giveResource: npcGiveResource,
          giveAmount: Math.floor(npcGiveAmount),
          receiveResource: npcReceiveResource,
          rate: NPC_DEFAULT_EXCHANGE_RATE,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(
        tMkt('toasts.npcSwapped', {
          amount: data.receiveAmount,
          resource: tRes(data.receiveResource),
        }),
        'success'
      );
      await Promise.all([loadMarket(), refreshSnapshot()]);
    } catch {
      setErrorMsg(tMkt('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 max-w-6xl w-full mx-auto pb-6">
      {/* Header */}
      <Surface tier="frame" elevation="surface" className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-[2px] border border-[var(--ds-border-gilded)] bg-[var(--ds-recessed)] flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5 text-[var(--ds-gold)]" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {tMkt('eyebrow')}
              </div>
              <h1 className="ds-display text-2xl sm:text-3xl text-[var(--ds-ink)] leading-tight">
                {tMkt('title')}
              </h1>
              <p className="ds-body text-xs sm:text-sm text-[var(--ds-ink-muted)]">
                {tMkt('subtitle')}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Badge tone="gold">
                  {tMkt('ratioBandBadge', {
                    min: config.marketMinRatio,
                    max: config.marketMaxRatio,
                  })}
                </Badge>
                <Badge tone={marketLevel > 0 ? 'olive' : 'ochre'}>
                  {tMkt('marketLevelBadge', {
                    polis: snapshot.name,
                    level: marketLevel,
                  })}
                </Badge>
              </div>
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => {
              void loadMarket();
              void refreshExpeditions();
            }}
            className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{tCommon('refresh')}</span>
          </Button>
        </div>
      </Surface>

      {/* Era II / MARKET >= 1 Requirement Banner */}
      {!meetsRequirement && (
        <Surface tier="gilded" elevation="surface" className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Lock className="w-5 h-5 text-[var(--ds-ochre-soft)] shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-xs sm:text-sm">
              <div className="font-semibold text-[var(--ds-gold-bright)]">
                {tMkt('requirement.title')}
              </div>
              <p className="text-[var(--ds-ink-muted)]">
                {tMkt('requirement.body', {
                  polis: snapshot.name,
                  era: snapshot.era,
                  level: marketLevel,
                })}
              </p>
            </div>
          </div>
          <Link
            href="/game/buildings"
            className="ds-btn ds-btn-primary min-h-[44px] px-4 text-xs font-semibold shrink-0"
          >
            {tMkt('requirement.cta')}
          </Link>
        </Surface>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs sm:text-sm text-[var(--ds-terracotta-soft)] flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Tabs */}
      <Surface tier="frame" elevation="surface" className="px-3 pt-1">
        <Tabs<MarketTabId>
          ariaLabel={tMkt('tabsAria')}
          activeId={tab}
          onChange={setTab}
          items={[
            {
              id: 'exchange',
              label: tMkt('tabs.exchange'),
              count: marketData?.offers.length ?? 0,
            },
            { id: 'transport', label: tMkt('tabs.transport') },
            { id: 'npc', label: tMkt('tabs.npc') },
            {
              id: 'convoys',
              label: tMkt('tabs.convoys'),
              count: activeConvoys.length,
            },
          ]}
        />
      </Surface>

      {/* TAB 1: P2P Exchange */}
      {tab === 'exchange' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Open Offers */}
          <Surface tier="frame" elevation="surface" className="lg:col-span-8 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-[var(--ds-gold)]" />
                <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                  {tMkt('exchange.openTitle')}
                </h2>
              </div>
              <Badge tone="pewter">
                {tMkt('exchange.escrowNote')}
              </Badge>
            </div>

            {!marketData || marketData.offers.length === 0 ? (
              <div className="p-6 text-center rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-sm text-[var(--ds-ink-subtle)]">
                {tMkt('exchange.empty')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {marketData.offers.map((offer) => {
                  const expSec = Math.max(
                    0,
                    Math.round((new Date(offer.expiresAt).getTime() - nowMs) / 1000)
                  );
                  const ratioInBand =
                    offer.ratio >= config.marketMinRatio - 1e-9 &&
                    offer.ratio <= config.marketMaxRatio + 1e-9;
                  return (
                    <div
                      key={offer.id}
                      className="p-3.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm ds-num">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ds-ink)]">
                            <ResourceIcon kind={offer.offerResource} size={15} />
                            <span>
                              {offer.offerAmount.toLocaleString()}{' '}
                              {tRes(offer.offerResource)}
                            </span>
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--ds-gold)]" />
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ds-gold-bright)]">
                            <ResourceIcon kind={offer.requestResource} size={15} />
                            <span>
                              {offer.requestAmount.toLocaleString()}{' '}
                              {tRes(offer.requestResource)}
                            </span>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--ds-ink-subtle)] ds-num">
                          <span>
                            {tMkt('exchange.seller', {
                              username: offer.sellerUsername,
                            })}
                          </span>
                          <Badge tone={ratioInBand ? 'olive' : 'ochre'}>
                            {tMkt('exchange.ratioLabel', {
                              ratio: offer.ratio.toFixed(2),
                            })}
                          </Badge>
                          <span>
                            {tMkt('exchange.expiresIn', {
                              time: fmtCountdown(expSec),
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {offer.isOwnOffer ? (
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleCancelOffer(offer.id)}
                            className="min-h-[44px] sm:min-h-[36px]"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{tMkt('exchange.cancelCta')}</span>
                          </Button>
                        ) : (
                          <Button
                            variant={meetsRequirement ? 'primary' : 'locked'}
                            size="sm"
                            disabled={busy || !meetsRequirement}
                            onClick={() => void handleAcceptOffer(offer.id)}
                            className="min-h-[44px] sm:min-h-[36px]"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>{tMkt('exchange.acceptCta')}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Surface>

          {/* Create Offer Form */}
          <Surface tier="gilded" elevation="surface" className="lg:col-span-4 p-5 space-y-4">
            <div>
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {tMkt('createOffer.eyebrow')}
              </div>
              <h2 className="ds-title text-xl text-[var(--ds-ink)]">
                {tMkt('createOffer.title')}
              </h2>
            </div>

            <form onSubmit={handleCreateOffer} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1.5">
                  <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                    {tMkt('createOffer.offerResource')}
                  </span>
                  <select
                    value={offerResource}
                    onChange={(e) =>
                      setOfferResource(e.target.value as CoreResourceKey)
                    }
                    className="w-full min-h-[44px] px-2.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                  >
                    {CORE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {tRes(k)}
                      </option>
                    ))}
                  </select>
                </label>
                <TextInput
                  label={tMkt('createOffer.offerAmount')}
                  type="number"
                  min={1}
                  max={Math.max(1, Math.floor(liveResources[offerResource]))}
                  value={offerAmount}
                  onChange={(e) =>
                    setOfferAmount(Math.max(0, Math.floor(Number(e.target.value) || 0)))
                  }
                  className="ds-num"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1.5">
                  <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                    {tMkt('createOffer.requestResource')}
                  </span>
                  <select
                    value={requestResource}
                    onChange={(e) =>
                      setRequestResource(e.target.value as CoreResourceKey)
                    }
                    className="w-full min-h-[44px] px-2.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                  >
                    {CORE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {tRes(k)}
                      </option>
                    ))}
                  </select>
                </label>
                <TextInput
                  label={tMkt('createOffer.requestAmount')}
                  type="number"
                  min={1}
                  value={requestAmount}
                  onChange={(e) =>
                    setRequestAmount(
                      Math.max(0, Math.floor(Number(e.target.value) || 0))
                    )
                  }
                  className="ds-num"
                />
              </div>

              <div className="p-2.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex items-center justify-between text-xs">
                <span className="text-[var(--ds-ink-subtle)]">
                  {tMkt('createOffer.ratioPreview')}
                </span>
                <Badge tone={draftRatioValid ? 'olive' : 'terracotta'}>
                  {draftRatio.toFixed(2)} ({config.marketMinRatio}–{config.marketMaxRatio})
                </Badge>
              </div>

              <Button
                type="submit"
                variant={meetsRequirement && draftRatioValid ? 'primary' : 'locked'}
                size="md"
                loading={busy}
                disabled={!meetsRequirement || !draftRatioValid}
                className="w-full min-h-[44px]"
              >
                <Package className="w-4 h-4" />
                <span>{tMkt('createOffer.submitCta')}</span>
              </Button>
            </form>
          </Surface>
        </div>
      )}

      {/* TAB 2: Internal Transport / Gift */}
      {tab === 'transport' && (
        <Surface tier="gilded" elevation="surface" className="p-5 sm:p-6 space-y-4 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {tMkt('transport.eyebrow')}
              </div>
              <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                {tMkt('transport.title')}
              </h2>
            </div>
            <Badge tone="ochre">
              {tMkt('transport.antiPushingBadge', {
                limit: config.antiPushingMaxDailyGift.toLocaleString(),
              })}
            </Badge>
          </div>

          <p className="text-xs text-[var(--ds-ink-muted)] leading-relaxed">
            {tMkt('transport.antiPushingNote', {
              limit: config.antiPushingMaxDailyGift.toLocaleString(),
            })}
          </p>

          <form onSubmit={handleTransport} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTransportMode('own');
                  setTargetPolisId(otherOwnPolises[0]?.id ?? '');
                }}
                className={`min-h-[44px] px-3 rounded-[2px] border text-xs font-semibold cursor-pointer transition-colors ${
                  transportMode === 'own'
                    ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)]'
                    : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[var(--ds-ink-muted)]'
                }`}
              >
                {tMkt('transport.modeOwn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTransportMode('other');
                  setTargetPolisId('');
                }}
                className={`min-h-[44px] px-3 rounded-[2px] border text-xs font-semibold cursor-pointer transition-colors ${
                  transportMode === 'other'
                    ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)]'
                    : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[var(--ds-ink-muted)]'
                }`}
              >
                {tMkt('transport.modeOther')}
              </button>
            </div>

            {transportMode === 'own' ? (
              <label className="block space-y-1.5">
                <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                  {tMkt('transport.destinationLabel')}
                </span>
                {otherOwnPolises.length === 0 ? (
                  <p className="text-xs text-[var(--ds-ink-subtle)] p-3 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)]">
                    {tMkt('transport.noColonies')}
                  </p>
                ) : (
                  <select
                    required
                    value={targetPolisId}
                    onChange={(e) => setTargetPolisId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                  >
                    <option value="">{tMkt('transport.selectPlaceholder')}</option>
                    {otherOwnPolises.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {tRealms(p.realm)} ({p.q}, {p.r})
                      </option>
                    ))}
                  </select>
                )}
              </label>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1.5">
                  <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                    {tMkt('transport.realmLabel')}
                  </span>
                  <select
                    value={targetRealm}
                    onChange={(e) => {
                      setTargetRealm(e.target.value as RealmType);
                      setTargetPolisId('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                  >
                    {REALM_IDS.map((rId) => (
                      <option key={rId} value={rId}>
                        {tRealms(rId)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                    {tMkt('transport.destinationLabel')}
                  </span>
                  <select
                    required
                    value={targetPolisId}
                    onChange={(e) => setTargetPolisId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                  >
                    <option value="">{tMkt('transport.selectPlaceholder')}</option>
                    {otherPlayerPolises.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.ownerUsername ?? p.username}) · ({p.q}, {p.r})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {CORE_KEYS.map((key) => {
                const avail = Math.max(0, Math.floor(liveResources[key]));
                return (
                  <label
                    key={key}
                    className="p-2.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1 text-[var(--ds-ink-muted)]">
                        <ResourceIcon kind={key} size={13} />
                        <span>{tRes(key)}</span>
                      </span>
                      <span className="ds-num text-[10px] text-[var(--ds-ink-subtle)]">
                        {avail.toLocaleString()}
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={avail}
                      value={cargo[key]}
                      onChange={(e) => {
                        const next = Math.max(
                          0,
                          Math.min(avail, Math.floor(Number(e.target.value) || 0))
                        );
                        setCargo((prev) => ({ ...prev, [key]: next }));
                      }}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-2 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-sm text-[var(--ds-ink)] ds-num text-right focus:outline-none focus:border-[var(--ds-gold)]"
                    />
                  </label>
                );
              })}
            </div>

            <Button
              type="submit"
              variant={
                meetsRequirement && targetPolisId && totalCargo > 0
                  ? 'primary'
                  : 'locked'
              }
              size="md"
              loading={busy}
              disabled={!meetsRequirement || !targetPolisId || totalCargo <= 0}
              className="w-full sm:w-auto min-h-[44px]"
            >
              <Truck className="w-4 h-4" />
              <span>{tMkt('transport.submitCta')}</span>
            </Button>
          </form>
        </Surface>
      )}

      {/* TAB 3: NPC Emergency Merchant */}
      {tab === 'npc' && (
        <Surface tier="gilded" elevation="surface" className="p-5 sm:p-6 space-y-4 max-w-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {tMkt('npc.eyebrow')}
              </div>
              <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                {tMkt('npc.title')}
              </h2>
            </div>
            <Badge tone="ochre">
              {tMkt('npc.rateBadge', { rate: NPC_DEFAULT_EXCHANGE_RATE })}
            </Badge>
          </div>

          <p className="text-xs text-[var(--ds-ink-muted)] leading-relaxed">
            {tMkt('npc.subtitle', { rate: NPC_DEFAULT_EXCHANGE_RATE })}
          </p>

          <div className="p-3.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] space-y-2">
            <div className="flex items-center justify-between text-xs ds-num">
              <span className="text-[var(--ds-ink-muted)]">
                {tMkt('npc.dailyCapLabel')}
              </span>
              <span className="font-semibold text-[var(--ds-gold-bright)]">
                {npcRemaining.toLocaleString()} / {npcDailyCap.toLocaleString()}
              </span>
            </div>
            <Gauge
              percent={npcDailyCap > 0 ? (npcUsedToday / npcDailyCap) * 100 : 100}
              tone={npcRemaining > 0 ? 'gold' : 'terracotta'}
              ariaLabel={tMkt('npc.dailyCapLabel')}
            />
          </div>

          <form onSubmit={handleNpcSwap} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="block space-y-1.5">
                  <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                    {tMkt('npc.giveLabel')}
                  </span>
                  <select
                    value={npcGiveResource}
                    onChange={(e) =>
                      setNpcGiveResource(e.target.value as CoreResourceKey)
                    }
                    className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                  >
                    {CORE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {tRes(k)}
                      </option>
                    ))}
                  </select>
                </label>
                <TextInput
                  label={tMkt('npc.amountLabel')}
                  type="number"
                  min={3}
                  max={Math.max(3, Math.min(npcRemaining, Math.floor(liveResources[npcGiveResource])))}
                  value={npcGiveAmount}
                  onChange={(e) =>
                    setNpcGiveAmount(
                      Math.max(0, Math.floor(Number(e.target.value) || 0))
                    )
                  }
                  className="ds-num"
                />
              </div>

              <div className="space-y-2">
                <label className="block space-y-1.5">
                  <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                    {tMkt('npc.receiveLabel')}
                  </span>
                  <select
                    value={npcReceiveResource}
                    onChange={(e) =>
                      setNpcReceiveResource(e.target.value as CoreResourceKey)
                    }
                    className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                  >
                    {CORE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {tRes(k)}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="p-3 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-recessed)] h-[64px] flex items-center justify-between ds-num">
                  <span className="text-xs text-[var(--ds-ink-subtle)]">
                    {tMkt('npc.estimatedReceive')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-base font-bold text-[var(--ds-gold-bright)]">
                    <ResourceIcon kind={npcReceiveResource} size={16} />
                    <span>{npcPreviewReceive.toLocaleString()}</span>
                  </span>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              variant={
                meetsRequirement &&
                npcPreviewReceive > 0 &&
                npcGiveAmount <= npcRemaining &&
                npcGiveResource !== npcReceiveResource
                  ? 'primary'
                  : 'locked'
              }
              size="md"
              loading={busy}
              disabled={
                !meetsRequirement ||
                npcPreviewReceive <= 0 ||
                npcGiveAmount > npcRemaining ||
                npcGiveResource === npcReceiveResource
              }
              className="w-full sm:w-auto min-h-[44px]"
            >
              <Coins className="w-4 h-4" />
              <span>{tMkt('npc.submitCta')}</span>
            </Button>
          </form>
        </Surface>
      )}

      {/* TAB 4: Active Merchant Convoys */}
      {tab === 'convoys' && (
        <Surface tier="frame" elevation="surface" className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Ship className="w-4 h-4 text-[var(--ds-gold)]" />
            <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
              {tMkt('convoys.title')}
            </h2>
          </div>

          {activeConvoys.length === 0 ? (
            <div className="p-6 text-center rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-sm text-[var(--ds-ink-subtle)]">
              {tMkt('convoys.empty')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeConvoys.map((exp) => {
                const etaIso =
                  exp.status === 'OUTBOUND'
                    ? exp.arrivesAt
                    : exp.returnAt ?? exp.arrivesAt;
                const etaSec = Math.max(
                  0,
                  Math.round((new Date(etaIso).getTime() - nowMs) / 1000)
                );
                return (
                  <div
                    key={exp.id}
                    className="p-3.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={exp.missionType === 'TRADE' ? 'gold' : 'lapis'}
                        >
                          {tMil.has(`movements.missions.${exp.missionType}`)
                            ? tMil(`movements.missions.${exp.missionType}`)
                            : exp.missionType}
                        </Badge>
                        <Badge tone="pewter">
                          {tMil(`movements.status.${exp.status}`)}
                        </Badge>
                        <span className="ds-num text-xs font-semibold text-[var(--ds-gold-bright)]">
                          {tMkt('convoys.eta', { time: fmtCountdown(etaSec) })}
                        </span>
                      </div>
                      <div className="ds-num text-xs text-[var(--ds-ink-muted)]">
                        {tRealms(exp.originRealm)} → {tRealms(exp.targetRealm)} ({exp.targetQ}, {exp.targetR})
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] ds-num">
                        {CORE_KEYS.map((k) => {
                          const qty = exp.cargo[k] ?? 0;
                          if (qty <= 0) return null;
                          return (
                            <span
                              key={k}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[var(--ds-surface)] border border-[var(--ds-border-hairline)]"
                            >
                              <ResourceIcon kind={k} size={12} />
                              <span>{qty.toLocaleString()}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {exp.status === 'OUTBOUND' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => void recallExpedition(exp.id)}
                        className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
                      >
                        {tMil('actions.recall')}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Surface>
      )}
    </div>
  );
}
