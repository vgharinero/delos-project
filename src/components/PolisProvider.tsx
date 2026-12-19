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
import { useTranslations } from 'next-intl';
import type { BuildingType, UserRole } from '@/db/schema';
import type { CoreResourceKey, ResourceKey } from '@/lib/game/constants';
import type { PolisSnapshot } from '@/lib/game/sync';
import type { ResourcePopupEvent } from '@/components/game/ResourcePlaque';

export type FeedbackToast = {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'warning';
};

const CORE_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

type PolisContextValue = {
  snapshot: PolisSnapshot;
  liveResources: Record<ResourceKey, number>;
  resourcePopups: ResourcePopupEvent[];
  nowMs: number;
  userRole: UserRole;
  username: string;
  busyAction: boolean;
  errorMsg: string | null;
  feedbackToast: FeedbackToast | null;
  clearError: () => void;
  refreshSnapshot: () => Promise<void>;
  upgradeBuilding: (buildingType: BuildingType) => Promise<void>;
  cancelQueueItem: (queueId: string) => Promise<void>;
};

const PolisContext = createContext<PolisContextValue | null>(null);

export function PolisProvider({
  initialSnapshot,
  userRole,
  username,
  children,
}: {
  initialSnapshot: PolisSnapshot;
  userRole: UserRole;
  username: string;
  children: React.ReactNode;
}) {
  const tToasts = useTranslations('toasts');
  const tBld = useTranslations('buildings');

  const [localSnapshot, setLocalSnapshot] = useState<PolisSnapshot | null>(null);
  const snapshot =
    localSnapshot && localSnapshot.lastSyncedAt >= initialSnapshot.lastSyncedAt
      ? localSnapshot
      : initialSnapshot;

  const [nowMs, setNowMs] = useState<number>(() =>
    new Date(initialSnapshot.lastSyncedAt).getTime()
  );
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<FeedbackToast | null>(null);
  const [resourcePopups, setResourcePopups] = useState<ResourcePopupEvent[]>([]);
  const syncedCompletionRef = useRef<string | null>(null);
  const popupSeqRef = useRef(1);

  const pushToast = useCallback(
    (text: string, tone: FeedbackToast['tone'] = 'info') => {
      setFeedbackToast({ id: Date.now(), text, tone });
    },
    []
  );

  const emitPopups = useCallback((events: Omit<ResourcePopupEvent, 'id'>[]) => {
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

  const refreshSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`/api/polis/${snapshot.id}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const next = (await res.json()) as PolisSnapshot;
      setLocalSnapshot(next);
      setNowMs(Date.now());
    } catch {
      // Ignore transient refresh errors
    }
  }, [snapshot.id]);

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
          void refreshSnapshot();
        }
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [pushToast, refreshSnapshot, snapshot.queue, tBld, tToasts]);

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

        const spendPopups: Omit<ResourcePopupEvent, 'id'>[] = [];
        for (const key of CORE_KEYS) {
          const delta = Math.round(prevResources[key] - updated.resources[key]);
          if (delta >= 1) {
            spendPopups.push({ key, amount: delta, isSpend: true });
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

        const refundPopups: Omit<ResourcePopupEvent, 'id'>[] = [];
        for (const key of CORE_KEYS) {
          const delta = Math.round(updated.resources[key] - prevResources[key]);
          if (delta >= 1) {
            refundPopups.push({ key, amount: delta, isSpend: false });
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
      liveResources,
      resourcePopups,
      nowMs,
      userRole,
      username,
      busyAction,
      errorMsg,
      feedbackToast,
      clearError: () => setErrorMsg(null),
      refreshSnapshot,
      upgradeBuilding,
      cancelQueueItem,
    }),
    [
      busyAction,
      cancelQueueItem,
      errorMsg,
      feedbackToast,
      liveResources,
      nowMs,
      refreshSnapshot,
      resourcePopups,
      snapshot,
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
