'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { BuildingType, RealmType, UserRole } from '@/db/schema';
import type { CoreResourceKey, ResourceKey } from '@/lib/game/constants';
import type { PolisSnapshot } from '@/lib/game/sync';
import type { PlayerRankingSummary } from '@/lib/game/server-state';
import type { EconomyDeltaPopup, EconomyPreview } from '@/components/ds';

export type FeedbackToast = {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'warning';
};

export type PolisSummary = {
  id: string;
  name: string;
  isCapital: boolean;
  realm: RealmType;
  q: number;
  r: number;
};

const CORE_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

type PolisContextValue = {
  snapshot: PolisSnapshot;
  allPolises: PolisSummary[];
  liveResources: Record<ResourceKey, number>;
  resourcePopups: EconomyDeltaPopup[];
  nowMs: number;
  userRole: UserRole;
  username: string;
  playerStats: PlayerRankingSummary;
  nightTruceEnabled: boolean;
  hoverPreview: EconomyPreview | null;
  setHoverPreview: (preview: EconomyPreview | null) => void;
  busyAction: boolean;
  switchingPolis: boolean;
  errorMsg: string | null;
  feedbackToast: FeedbackToast | null;
  pushToast: (text: string, tone?: FeedbackToast['tone']) => void;
  clearError: () => void;
  refreshSnapshot: (polisId?: string) => Promise<void>;
  selectPolis: (polisId: string) => Promise<void>;
  upgradeBuilding: (buildingType: BuildingType) => Promise<void>;
  cancelQueueItem: (queueId: string) => Promise<void>;
};

const PolisContext = createContext<PolisContextValue | null>(null);

export function PolisProvider({
  initialSnapshot,
  initialPolises,
  initialPlayerStats,
  nightTruceEnabled,
  userRole,
  username,
  children,
}: {
  initialSnapshot: PolisSnapshot;
  initialPolises: PolisSummary[];
  initialPlayerStats: PlayerRankingSummary;
  nightTruceEnabled: boolean;
  userRole: UserRole;
  username: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const tToasts = useTranslations('toasts');
  const tBld = useTranslations('buildings');

  const [localSnapshot, setLocalSnapshot] = useState<PolisSnapshot | null>(null);
  const snapshot = localSnapshot ?? initialSnapshot;

  const [nowMs, setNowMs] = useState<number>(() =>
    new Date(initialSnapshot.lastSyncedAt).getTime()
  );
  const [busyAction, setBusyAction] = useState(false);
  const [switchingPolis, setSwitchingPolis] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<FeedbackToast | null>(null);
  const [resourcePopups, setResourcePopups] = useState<EconomyDeltaPopup[]>([]);
  const [hoverPreview, setHoverPreview] = useState<EconomyPreview | null>(null);
  const syncedCompletionRef = useRef<string | null>(null);
  const popupSeqRef = useRef(1);

  const playerStats = initialPlayerStats;

  const pushToast = useCallback(
    (text: string, tone: FeedbackToast['tone'] = 'info') => {
      setFeedbackToast({ id: Date.now(), text, tone });
    },
    []
  );

  const emitPopups = useCallback((events: Omit<EconomyDeltaPopup, 'id'>[]) => {
    if (events.length === 0) return;
    const stamped = events.map((ev) => ({
      ...ev,
      id: popupSeqRef.current++,
    }));
    const ids = new Set(stamped.map((s) => s.id));
    setResourcePopups((prev) => [...prev, ...stamped]);
    window.setTimeout(() => {
      setResourcePopups((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 1250);
  }, []);

  useEffect(() => {
    if (!feedbackToast) return;
    const timer = window.setTimeout(() => {
      setFeedbackToast(null);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [feedbackToast]);

  const refreshSnapshot = useCallback(
    async (polisId?: string) => {
      const targetId = polisId ?? snapshot.id;
      try {
        const res = await fetch(`/api/polis/${targetId}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const next = (await res.json()) as PolisSnapshot;
        setLocalSnapshot(next);
        setNowMs(Date.now());
      } catch {
        // Ignore transient refresh errors
      }
    },
    [snapshot.id]
  );

  const selectPolis = useCallback(
    async (polisId: string) => {
      if (polisId === snapshot.id || switchingPolis) return;
      setSwitchingPolis(true);
      setErrorMsg(null);
      setHoverPreview(null);
      try {
        await refreshSnapshot(polisId);
        const target = initialPolises.find((p) => p.id === polisId);
        if (target) {
          pushToast(`Polis activa: ${target.name}`, 'info');
        }
      } finally {
        setSwitchingPolis(false);
      }
    },
    [initialPolises, pushToast, refreshSnapshot, snapshot.id, switchingPolis]
  );

  // Tick every second for smooth tabular counters and countdown timers
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);

      const firstQueue = snapshot.queue[0];
      if (firstQueue) {
        const completeAtMs = new Date(firstQueue.completesAt).getTime();
        if (
          t >= completeAtMs &&
          syncedCompletionRef.current !== firstQueue.id
        ) {
          syncedCompletionRef.current = firstQueue.id;
          pushToast(
            tToasts('completed', {
              building: tBld(`items.${firstQueue.buildingType}.name`),
              level: firstQueue.targetLevel,
            }),
            'success'
          );
          void refreshSnapshot().then(() => {
            router.refresh();
          });
        }
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [pushToast, refreshSnapshot, router, snapshot.queue, tBld, tToasts]);

  const liveResources = useMemo<Record<ResourceKey, number>>(() => {
    const syncedAtMs = new Date(snapshot.lastSyncedAt).getTime();
    const elapsedHours = Math.max(0, (nowMs - syncedAtMs) / 3_600_000);

    const calc = (key: ResourceKey) =>
      Math.min(
        snapshot.storageCapacity[key],
        Math.floor(snapshot.resources[key] + snapshot.ratesPerHour[key] * elapsedHours)
      );

    return {
      wood: calc('wood'),
      stone: calc('stone'),
      grain: calc('grain'),
      gold: calc('gold'),
      faith: calc('faith'),
    };
  }, [nowMs, snapshot]);

  const upgradeBuilding = useCallback(
    async (buildingType: BuildingType) => {
      if (busyAction) return;
      const prevResources = { ...liveResources };
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/polis/${snapshot.id}/buildings/upgrade`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ buildingType }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(payload.error || 'Upgrade failed');
          return;
        }
        const updated = payload as PolisSnapshot;
        setLocalSnapshot(updated);
        setNowMs(Date.now());
        setHoverPreview(null);

        const spendPopups: Omit<EconomyDeltaPopup, 'id'>[] = [];
        for (const key of CORE_KEYS) {
          const delta = Math.round(prevResources[key] - updated.resources[key]);
          if (delta >= 1) {
            spendPopups.push({
              key,
              text: `−${delta.toLocaleString('es-ES')}`,
              isSpend: true,
            });
          }
        }
        emitPopups(spendPopups);

        const newest = updated.queue[updated.queue.length - 1];
        if (newest) {
          pushToast(
            tToasts('queued', {
              building: tBld(`items.${newest.buildingType}.name`),
              level: newest.targetLevel,
            }),
            'success'
          );
        }
      } catch {
        setErrorMsg('Network error');
      } finally {
        setBusyAction(false);
      }
    },
    [busyAction, emitPopups, liveResources, pushToast, snapshot.id, tBld, tToasts]
  );

  const cancelQueueItem = useCallback(
    async (queueId: string) => {
      if (busyAction) return;
      const prevResources = { ...liveResources };
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/polis/${snapshot.id}/buildings/queue/${queueId}`,
          { method: 'DELETE' }
        );
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(payload.error || 'Cancel failed');
          return;
        }
        const updated = payload as PolisSnapshot;
        setLocalSnapshot(updated);
        setNowMs(Date.now());

        const refundPopups: Omit<EconomyDeltaPopup, 'id'>[] = [];
        for (const key of CORE_KEYS) {
          const delta = Math.round(updated.resources[key] - prevResources[key]);
          if (delta >= 1) {
            refundPopups.push({
              key,
              text: `+${delta.toLocaleString('es-ES')}`,
              isSpend: false,
            });
          }
        }
        emitPopups(refundPopups);
        pushToast(tToasts('canceled'), 'warning');
      } catch {
        setErrorMsg('Network error');
      } finally {
        setBusyAction(false);
      }
    },
    [busyAction, emitPopups, liveResources, pushToast, snapshot.id, tToasts]
  );

  const value = useMemo<PolisContextValue>(
    () => ({
      snapshot,
      allPolises: initialPolises,
      liveResources,
      resourcePopups,
      nowMs,
      userRole,
      username,
      playerStats,
      nightTruceEnabled,
      hoverPreview,
      setHoverPreview,
      busyAction,
      switchingPolis,
      errorMsg,
      feedbackToast,
      pushToast,
      clearError: () => setErrorMsg(null),
      refreshSnapshot,
      selectPolis,
      upgradeBuilding,
      cancelQueueItem,
    }),
    [
      busyAction,
      cancelQueueItem,
      errorMsg,
      feedbackToast,
      hoverPreview,
      initialPolises,
      liveResources,
      nightTruceEnabled,
      nowMs,
      playerStats,
      pushToast,
      refreshSnapshot,
      resourcePopups,
      selectPolis,
      snapshot,
      switchingPolis,
      upgradeBuilding,
      userRole,
      username,
    ]
  );

  return <PolisContext.Provider value={value}>{children}</PolisContext.Provider>;
}

export function usePolis(): PolisContextValue {
  const ctx = useContext(PolisContext);
  if (!ctx) {
    throw new Error('usePolis must be used inside <PolisProvider>');
  }
  return ctx;
}
