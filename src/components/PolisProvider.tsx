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
import type {
  BuildingType,
  DevotionId,
  DivinePowerId,
  DoctrineId,
  EraNumber,
  MinorGodId,
  RealmType,
  TechId,
  UserRole,
} from '@/db/schema';
import type { CoreResourceKey, ResourceKey } from '@/lib/game/constants';
import type { ProgressionStateSnapshot } from '@/lib/game/progression-actions';
import type { PolisSnapshot } from '@/lib/game/sync';
import type { PlayerRankingSummary } from '@/lib/game/server-state';
import type { EconomyDeltaPopup, EconomyPreview } from '@/components/ds';
import type {
  CombatReportView,
  ExpeditionCargoInput,
  ExpeditionMissionType,
  ExpeditionView,
  MilitaryStateView,
} from './military-types';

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
  era?: EraNumber;
  q: number;
  r: number;
};

const CORE_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

const ERA_ID_BY_NUM: Record<EraNumber, 'ARCHAIC' | 'CLASSICAL' | 'HEROIC' | 'MYTHIC'> = {
  1: 'ARCHAIC',
  2: 'CLASSICAL',
  3: 'HEROIC',
  4: 'MYTHIC',
};

type PolisContextValue = {
  snapshot: PolisSnapshot;
  progression: ProgressionStateSnapshot | null;
  progressionLoading: boolean;
  military: MilitaryStateView | null;
  militaryLoading: boolean;
  expeditions: ExpeditionView[];
  reports: CombatReportView[];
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
  refreshProgression: (polisId?: string) => Promise<void>;
  refreshMilitary: (polisId?: string) => Promise<void>;
  refreshExpeditions: () => Promise<void>;
  refreshReports: () => Promise<void>;
  selectPolis: (polisId: string) => Promise<void>;
  upgradeBuilding: (buildingType: BuildingType) => Promise<void>;
  cancelQueueItem: (queueId: string) => Promise<void>;
  ascendEra: (minorGodId?: MinorGodId | null) => Promise<boolean>;
  startScience: (techId: TechId) => Promise<boolean>;
  cancelScience: (queueId: string) => Promise<boolean>;
  startDevotion: (devotionId: DevotionId) => Promise<boolean>;
  cancelDevotion: (queueId: string) => Promise<boolean>;
  castPower: (powerId: DivinePowerId) => Promise<boolean>;
  recruitMilitary: (
    kind: 'unit' | 'defense',
    entityId: string,
    quantity: number
  ) => Promise<boolean>;
  cancelMilitaryQueue: (queueId: string) => Promise<boolean>;
  setDefensiveDoctrine: (doctrine: DoctrineId) => Promise<boolean>;
  dispatchExpedition: (payload: {
    originPolisId: string;
    missionType: ExpeditionMissionType;
    doctrine: DoctrineId;
    units: Record<string, number>;
    targetPoiId?: string;
    targetPolisId?: string;
    targetTerritoryId?: string;
    targetExpeditionId?: string;
    targetTitanId?: string;
    sacGroupId?: string;
    targetRealm?: RealmType;
    targetQ?: number;
    targetR?: number;
    cargo?: ExpeditionCargoInput;
  }) => Promise<{ ok: boolean; errorCode?: string; errorMessage?: string }>;
  recallExpedition: (expeditionId: string) => Promise<boolean>;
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
  const tShell = useTranslations('shell');
  const tProg = useTranslations('progression');
  const tMil = useTranslations('military');

  const [localSnapshot, setLocalSnapshot] = useState<PolisSnapshot | null>(null);
  const snapshot = localSnapshot ?? initialSnapshot;

  const [progression, setProgression] = useState<ProgressionStateSnapshot | null>(
    null
  );
  const [progressionLoading, setProgressionLoading] = useState(false);

  const [military, setMilitary] = useState<MilitaryStateView | null>(null);
  const [militaryLoading, setMilitaryLoading] = useState(false);
  const [expeditions, setExpeditions] = useState<ExpeditionView[]>([]);
  const [reports, setReports] = useState<CombatReportView[]>([]);

  const [nowMs, setNowMs] = useState<number>(() =>
    new Date(initialSnapshot.lastSyncedAt).getTime()
  );
  const [busyAction, setBusyAction] = useState(false);
  const [switchingPolis, setSwitchingPolis] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<FeedbackToast | null>(null);
  const [resourcePopups, setResourcePopups] = useState<EconomyDeltaPopup[]>([]);
  const [hoverPreview, setHoverPreview] = useState<EconomyPreview | null>(null);
  const syncedEventsRef = useRef<Set<string>>(new Set());
  const popupSeqRef = useRef(1);

  const playerStats = initialPlayerStats;

  const pushToast = useCallback(
    (text: string, tone: FeedbackToast['tone'] = 'info') => {
      setFeedbackToast({ id: Date.now(), text, tone });
    },
    []
  );

  const resolveErrorText = useCallback(
    (payload: { code?: string; error?: string } | null | undefined) => {
      if (payload?.code && tProg.has(`errors.${payload.code}`)) {
        return tProg(`errors.${payload.code}`);
      }
      return payload?.error || tProg('errors.GENERIC');
    },
    [tProg]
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

  const refreshProgression = useCallback(
    async (polisId?: string) => {
      const targetId = polisId ?? snapshot.id;
      setProgressionLoading(true);
      try {
        const res = await fetch(
          `/api/progression?polisId=${encodeURIComponent(targetId)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = (await res.json()) as ProgressionStateSnapshot;
        setProgression(data);
      } catch {
        // Ignore transient refresh errors
      } finally {
        setProgressionLoading(false);
      }
    },
    [snapshot.id]
  );

  const resolveMilitaryError = useCallback(
    (payload: { code?: string; error?: string } | null | undefined) => {
      if (payload?.code && tMil.has(`errors.${payload.code}`)) {
        return tMil(`errors.${payload.code}`);
      }
      return payload?.error || tMil('errors.GENERIC');
    },
    [tMil]
  );

  const refreshMilitary = useCallback(
    async (polisId?: string) => {
      const targetId = polisId ?? snapshot.id;
      setMilitaryLoading(true);
      try {
        const res = await fetch(
          `/api/military?polisId=${encodeURIComponent(targetId)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = (await res.json()) as MilitaryStateView;
        setMilitary(data);
      } catch {
        // Ignore transient refresh errors
      } finally {
        setMilitaryLoading(false);
      }
    },
    [snapshot.id]
  );

  const refreshExpeditions = useCallback(async () => {
    try {
      const res = await fetch('/api/expeditions', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { expeditions: ExpeditionView[] };
      setExpeditions(data.expeditions ?? []);
    } catch {
      // Ignore transient refresh errors
    }
  }, []);

  const refreshReports = useCallback(async () => {
    try {
      const res = await fetch('/api/reports?limit=30', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { reports: CombatReportView[] };
      setReports(data.reports ?? []);
    } catch {
      // Ignore transient refresh errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/progression?polisId=${encodeURIComponent(snapshot.id)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as ProgressionStateSnapshot;
        if (active) {
          setProgression(data);
        }
      })
      .catch(() => {
        // Ignore transient refresh errors
      });

    fetch(`/api/military?polisId=${encodeURIComponent(snapshot.id)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as MilitaryStateView;
        if (active) {
          setMilitary(data);
        }
      })
      .catch(() => {
        // Ignore transient refresh errors
      });

    fetch('/api/expeditions', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as { expeditions: ExpeditionView[] };
        if (active) {
          setExpeditions(data.expeditions ?? []);
        }
      })
      .catch(() => {
        // Ignore transient refresh errors
      });

    fetch('/api/reports?limit=30', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as { reports: CombatReportView[] };
        if (active) {
          setReports(data.reports ?? []);
        }
      })
      .catch(() => {
        // Ignore transient refresh errors
      });

    return () => {
      active = false;
    };
  }, [snapshot.id]);

  const selectPolis = useCallback(
    async (polisId: string) => {
      if (polisId === snapshot.id || switchingPolis) return;
      setSwitchingPolis(true);
      setErrorMsg(null);
      setHoverPreview(null);
      try {
        await Promise.all([
          refreshSnapshot(polisId),
          refreshProgression(polisId),
          refreshMilitary(polisId),
        ]);
        const target = initialPolises.find((p) => p.id === polisId);
        if (target) {
          pushToast(tShell('activePolisToast', { name: target.name }), 'info');
        }
      } finally {
        setSwitchingPolis(false);
      }
    },
    [
      initialPolises,
      pushToast,
      refreshMilitary,
      refreshProgression,
      refreshSnapshot,
      snapshot.id,
      switchingPolis,
      tShell,
    ]
  );

  // Tick every second for smooth tabular counters and countdown timers
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);

      const firstQueue = snapshot.queue[0];
      if (firstQueue) {
        const completeAtMs = new Date(firstQueue.completesAt).getTime();
        const key = `build:${firstQueue.id}`;
        if (t >= completeAtMs && !syncedEventsRef.current.has(key)) {
          syncedEventsRef.current.add(key);
          pushToast(
            tToasts('completed', {
              building: tBld(`items.${firstQueue.buildingType}.name`),
              level: firstQueue.targetLevel,
            }),
            'success'
          );
          void Promise.all([refreshSnapshot(), refreshProgression()]).then(() => {
            router.refresh();
          });
        }
      }

      for (const rItem of snapshot.researchQueue) {
        const completeAtMs = new Date(rItem.completesAt).getTime();
        const key = `research:${rItem.id}`;
        if (t >= completeAtMs && !syncedEventsRef.current.has(key)) {
          syncedEventsRef.current.add(key);
          const nameKey =
            rItem.track === 'science'
              ? `techs.${rItem.targetId}.name`
              : `devotions.${rItem.targetId}.name`;
          const name = tProg.has(nameKey) ? tProg(nameKey) : rItem.targetId;
          pushToast(
            tProg(
              rItem.track === 'science'
                ? 'toasts.scienceCompleted'
                : 'toasts.devotionCompleted',
              { name, level: rItem.targetLevel }
            ),
            'success'
          );
          void Promise.all([refreshSnapshot(), refreshProgression()]).then(() => {
            router.refresh();
          });
        }
      }

      for (const power of snapshot.activeDivinePowers) {
        const expiresAtMs = new Date(power.expiresAt).getTime();
        const key = `power:${power.id}`;
        if (t >= expiresAtMs && !syncedEventsRef.current.has(key)) {
          syncedEventsRef.current.add(key);
          pushToast(
            tProg('toasts.powerExpired', {
              name: tProg(`divinePowers.${power.powerId}.name`),
            }),
            'info'
          );
          void Promise.all([refreshSnapshot(), refreshProgression()]).then(() => {
            router.refresh();
          });
        }
      }

      if (military?.queue) {
        for (const qItem of military.queue) {
          const completeAtMs = new Date(qItem.completesAt).getTime();
          const key = `unit:${qItem.id}`;
          if (t >= completeAtMs && !syncedEventsRef.current.has(key)) {
            syncedEventsRef.current.add(key);
            const nameKey =
              qItem.queueKind === 'unit'
                ? `units.${qItem.entityId}.name`
                : `defenses.${qItem.entityId}.name`;
            const name = tMil.has(nameKey) ? tMil(nameKey) : qItem.entityId;
            pushToast(tShell('unitQueueCompleted', { name }), 'success');
            void Promise.all([refreshSnapshot(), refreshMilitary()]).then(() => {
              router.refresh();
            });
          }
        }
      }

      for (const exp of expeditions) {
        if (exp.status === 'OUTBOUND') {
          const arriveMs = new Date(exp.arrivesAt).getTime();
          const key = `exp-arr:${exp.id}`;
          if (t >= arriveMs && !syncedEventsRef.current.has(key)) {
            syncedEventsRef.current.add(key);
            void Promise.all([
              refreshSnapshot(),
              refreshMilitary(),
              refreshExpeditions(),
              refreshReports(),
            ]);
          }
        } else if (
          (exp.status === 'RETURNING' || exp.status === 'RECALLED') &&
          exp.returnAt
        ) {
          const returnMs = new Date(exp.returnAt).getTime();
          const key = `exp-ret:${exp.id}`;
          if (t >= returnMs && !syncedEventsRef.current.has(key)) {
            syncedEventsRef.current.add(key);
            pushToast(tShell('expeditionCompleted', { polis: snapshot.name }), 'success');
            void Promise.all([
              refreshSnapshot(),
              refreshMilitary(),
              refreshExpeditions(),
              refreshReports(),
            ]);
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [
    expeditions,
    military?.queue,
    pushToast,
    refreshExpeditions,
    refreshMilitary,
    refreshProgression,
    refreshReports,
    refreshSnapshot,
    router,
    snapshot.activeDivinePowers,
    snapshot.name,
    snapshot.queue,
    snapshot.researchQueue,
    tBld,
    tMil,
    tProg,
    tShell,
    tToasts,
  ]);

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

  const emitSpendDelta = useCallback(
    (prev: Record<ResourceKey, number>, next: PolisSnapshot) => {
      const popups: Omit<EconomyDeltaPopup, 'id'>[] = [];
      for (const key of CORE_KEYS) {
        const delta = Math.round(prev[key] - next.resources[key]);
        if (delta >= 1) {
          popups.push({
            key,
            text: `−${delta.toLocaleString()}`,
            isSpend: true,
          });
        }
      }
      emitPopups(popups);
    },
    [emitPopups]
  );

  const emitRefundDelta = useCallback(
    (prev: Record<ResourceKey, number>, next: PolisSnapshot) => {
      const popups: Omit<EconomyDeltaPopup, 'id'>[] = [];
      for (const key of CORE_KEYS) {
        const delta = Math.round(next.resources[key] - prev[key]);
        if (delta >= 1) {
          popups.push({
            key,
            text: `+${delta.toLocaleString()}`,
            isSpend: false,
          });
        }
      }
      emitPopups(popups);
    },
    [emitPopups]
  );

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
        emitSpendDelta(prevResources, updated);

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
        void refreshProgression(updated.id);
      } catch {
        setErrorMsg(tProg('errors.GENERIC'));
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      emitSpendDelta,
      liveResources,
      pushToast,
      refreshProgression,
      snapshot.id,
      tBld,
      tProg,
      tToasts,
    ]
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
        emitRefundDelta(prevResources, updated);
        pushToast(tToasts('canceled'), 'warning');
        void refreshProgression(updated.id);
      } catch {
        setErrorMsg(tProg('errors.GENERIC'));
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      emitRefundDelta,
      liveResources,
      pushToast,
      refreshProgression,
      snapshot.id,
      tProg,
      tToasts,
    ]
  );

  const ascendEra = useCallback(
    async (minorGodId?: MinorGodId | null): Promise<boolean> => {
      if (busyAction) return false;
      const prevResources = { ...liveResources };
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/polis/${snapshot.id}/era/ascend`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(minorGodId ? { minorGodId } : {}),
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveErrorText(payload));
          return false;
        }
        const updated = payload.polis as PolisSnapshot;
        setLocalSnapshot(updated);
        setNowMs(Date.now());
        setHoverPreview(null);
        emitSpendDelta(prevResources, updated);
        const eraId = ERA_ID_BY_NUM[updated.era];
        pushToast(
          tProg('toasts.eraAscended', {
            polis: updated.name,
            era: tProg(`eras.${eraId}.name`),
          }),
          'success'
        );
        await refreshProgression(updated.id);
        router.refresh();
        return true;
      } catch {
        setErrorMsg(tProg('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      emitSpendDelta,
      liveResources,
      pushToast,
      refreshProgression,
      resolveErrorText,
      router,
      snapshot.id,
      tProg,
    ]
  );

  const startScience = useCallback(
    async (techId: TechId): Promise<boolean> => {
      if (busyAction) return false;
      const prevResources = { ...liveResources };
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/research/science/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ polisId: snapshot.id, techId }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveErrorText(payload));
          return false;
        }
        const updated = payload.polis as PolisSnapshot;
        setLocalSnapshot(updated);
        setNowMs(Date.now());
        setHoverPreview(null);
        emitSpendDelta(prevResources, updated);
        pushToast(
          tProg('toasts.scienceQueued', {
            name: tProg(`techs.${techId}.name`),
            level: payload.queueItem.targetLevel,
          }),
          'success'
        );
        await refreshProgression(updated.id);
        return true;
      } catch {
        setErrorMsg(tProg('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      emitSpendDelta,
      liveResources,
      pushToast,
      refreshProgression,
      resolveErrorText,
      snapshot.id,
      tProg,
    ]
  );

  const cancelScience = useCallback(
    async (queueId: string): Promise<boolean> => {
      if (busyAction) return false;
      const prevResources = { ...liveResources };
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/research/science/${queueId}`, {
          method: 'DELETE',
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveErrorText(payload));
          return false;
        }
        const updated = payload.polis as PolisSnapshot;
        setLocalSnapshot(updated);
        setNowMs(Date.now());
        emitRefundDelta(prevResources, updated);
        pushToast(tProg('toasts.scienceCanceled'), 'warning');
        await refreshProgression(updated.id);
        return true;
      } catch {
        setErrorMsg(tProg('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      emitRefundDelta,
      liveResources,
      pushToast,
      refreshProgression,
      resolveErrorText,
      tProg,
    ]
  );

  const startDevotion = useCallback(
    async (devotionId: DevotionId): Promise<boolean> => {
      if (busyAction) return false;
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/research/devotion/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ polisId: snapshot.id, devotionId }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveErrorText(payload));
          return false;
        }
        const updated = payload.polis as PolisSnapshot;
        setLocalSnapshot(updated);
        setNowMs(Date.now());
        pushToast(
          tProg('toasts.devotionQueued', {
            name: tProg(`devotions.${devotionId}.name`),
            level: payload.queueItem.targetLevel,
          }),
          'success'
        );
        await refreshProgression(updated.id);
        return true;
      } catch {
        setErrorMsg(tProg('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      pushToast,
      refreshProgression,
      resolveErrorText,
      snapshot.id,
      tProg,
    ]
  );

  const cancelDevotion = useCallback(
    async (queueId: string): Promise<boolean> => {
      if (busyAction) return false;
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/research/devotion/${queueId}`, {
          method: 'DELETE',
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveErrorText(payload));
          return false;
        }
        const updated = payload.polis as PolisSnapshot;
        setLocalSnapshot(updated);
        setNowMs(Date.now());
        pushToast(tProg('toasts.devotionCanceled'), 'warning');
        await refreshProgression(updated.id);
        return true;
      } catch {
        setErrorMsg(tProg('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [busyAction, pushToast, refreshProgression, resolveErrorText, tProg]
  );

  const castPower = useCallback(
    async (powerId: DivinePowerId): Promise<boolean> => {
      if (busyAction) return false;
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/divine-powers/cast', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ polisId: snapshot.id, powerId }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveErrorText(payload));
          return false;
        }
        const updated = payload.polis as PolisSnapshot;
        setLocalSnapshot(updated);
        setNowMs(Date.now());
        pushToast(
          tProg('toasts.powerCast', {
            name: tProg(`divinePowers.${powerId}.name`),
            polis: updated.name,
          }),
          'success'
        );
        await refreshProgression(updated.id);
        return true;
      } catch {
        setErrorMsg(tProg('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [busyAction, pushToast, refreshProgression, resolveErrorText, snapshot.id, tProg]
  );

  const recruitMilitary = useCallback(
    async (
      kind: 'unit' | 'defense',
      entityId: string,
      quantity: number
    ): Promise<boolean> => {
      if (busyAction) return false;
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/polis/${snapshot.id}/military/recruit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, entityId, quantity }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveMilitaryError(payload));
          return false;
        }
        const nameKey =
          kind === 'unit' ? `units.${entityId}.name` : `defenses.${entityId}.name`;
        const name = tMil.has(nameKey) ? tMil(nameKey) : entityId;
        pushToast(tMil('toasts.recruited', { qty: quantity, name }), 'success');
        await Promise.all([refreshSnapshot(), refreshMilitary()]);
        return true;
      } catch {
        setErrorMsg(tMil('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      pushToast,
      refreshMilitary,
      refreshSnapshot,
      resolveMilitaryError,
      snapshot.id,
      tMil,
    ]
  );

  const cancelMilitaryQueue = useCallback(
    async (queueId: string): Promise<boolean> => {
      if (busyAction) return false;
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/polis/${snapshot.id}/military/queue/${queueId}`,
          { method: 'DELETE' }
        );
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveMilitaryError(payload));
          return false;
        }
        pushToast(
          tMil('toasts.canceled', {
            count: payload.remainingCanceled ?? 0,
          }),
          'warning'
        );
        await Promise.all([refreshSnapshot(), refreshMilitary()]);
        return true;
      } catch {
        setErrorMsg(tMil('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      pushToast,
      refreshMilitary,
      refreshSnapshot,
      resolveMilitaryError,
      snapshot.id,
      tMil,
    ]
  );

  const setDefensiveDoctrine = useCallback(
    async (doctrine: DoctrineId): Promise<boolean> => {
      if (busyAction) return false;
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/polis/${snapshot.id}/doctrine`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ doctrine }),
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveMilitaryError(payload));
          return false;
        }
        const docName = tMil(`doctrines.${doctrine}.name`);
        pushToast(tShell('doctrineUpdated', { doctrine: docName }), 'success');
        await Promise.all([refreshSnapshot(), refreshMilitary()]);
        return true;
      } catch {
        setErrorMsg(tMil('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      pushToast,
      refreshMilitary,
      refreshSnapshot,
      resolveMilitaryError,
      snapshot.id,
      tMil,
      tShell,
    ]
  );

  const dispatchExpedition = useCallback(
    async (payload: {
      originPolisId: string;
      missionType: ExpeditionMissionType;
      doctrine: DoctrineId;
      units: Record<string, number>;
      targetPoiId?: string;
      targetPolisId?: string;
      targetTerritoryId?: string;
      targetExpeditionId?: string;
      targetTitanId?: string;
      sacGroupId?: string;
      targetRealm?: RealmType;
      targetQ?: number;
      targetR?: number;
      cargo?: ExpeditionCargoInput;
    }): Promise<{ ok: boolean; errorCode?: string; errorMessage?: string }> => {
      if (busyAction) return { ok: false };
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/expeditions/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          const msg = resolveMilitaryError(data);
          return { ok: false, errorCode: data.code, errorMessage: msg };
        }
        pushToast(tMil('toasts.dispatched'), 'success');
        await Promise.all([
          refreshSnapshot(),
          refreshMilitary(),
          refreshExpeditions(),
        ]);
        return { ok: true };
      } catch {
        return { ok: false, errorMessage: tMil('errors.GENERIC') };
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      pushToast,
      refreshExpeditions,
      refreshMilitary,
      refreshSnapshot,
      resolveMilitaryError,
      tMil,
    ]
  );

  const recallExpedition = useCallback(
    async (expeditionId: string): Promise<boolean> => {
      if (busyAction) return false;
      setBusyAction(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/expeditions/${expeditionId}/recall`, {
          method: 'POST',
        });
        const payload = await res.json();
        if (!res.ok) {
          setErrorMsg(resolveMilitaryError(payload));
          return false;
        }
        pushToast(tMil('toasts.recalled'), 'warning');
        await Promise.all([refreshExpeditions(), refreshSnapshot(), refreshMilitary()]);
        return true;
      } catch {
        setErrorMsg(tMil('errors.GENERIC'));
        return false;
      } finally {
        setBusyAction(false);
      }
    },
    [
      busyAction,
      pushToast,
      refreshExpeditions,
      refreshMilitary,
      refreshSnapshot,
      resolveMilitaryError,
      tMil,
    ]
  );

  const value = useMemo<PolisContextValue>(
    () => ({
      snapshot,
      progression,
      progressionLoading,
      military,
      militaryLoading,
      expeditions,
      reports,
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
      refreshProgression,
      refreshMilitary,
      refreshExpeditions,
      refreshReports,
      selectPolis,
      upgradeBuilding,
      cancelQueueItem,
      ascendEra,
      startScience,
      cancelScience,
      startDevotion,
      cancelDevotion,
      castPower,
      recruitMilitary,
      cancelMilitaryQueue,
      setDefensiveDoctrine,
      dispatchExpedition,
      recallExpedition,
    }),
    [
      ascendEra,
      busyAction,
      cancelDevotion,
      cancelMilitaryQueue,
      cancelQueueItem,
      cancelScience,
      castPower,
      dispatchExpedition,
      errorMsg,
      expeditions,
      feedbackToast,
      hoverPreview,
      initialPolises,
      liveResources,
      military,
      militaryLoading,
      nightTruceEnabled,
      nowMs,
      playerStats,
      progression,
      progressionLoading,
      pushToast,
      recallExpedition,
      recruitMilitary,
      refreshExpeditions,
      refreshMilitary,
      refreshProgression,
      refreshReports,
      refreshSnapshot,
      reports,
      resourcePopups,
      selectPolis,
      setDefensiveDoctrine,
      snapshot,
      startDevotion,
      startScience,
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
