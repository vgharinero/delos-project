'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Check,
  Crown,
  Edit3,
  ExternalLink,
  Flag,
  Handshake,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  ScrollText,
  Shield,
  Swords,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import type { GodType, RealmType } from '@/db/schema';
import {
  canAllianceRolePerform,
  canChangeAllianceRole,
  canKickAllianceMember,
  type AllianceRole,
  type DiplomacyStatus,
  type SacMissionType,
  type SacTargetType,
} from '@/lib/game/alliances';
import type { CoreResourceKey } from '@/lib/game/constants';
import { formatCanonicalCoord, generateRealmGrid } from '@/lib/game/map-generator';
import { REALM_IDS } from '@/lib/game/registries';
import {
  Badge,
  Button,
  Modal,
  ResourceIcon,
  Surface,
  Tabs,
  TextInput,
  type MineralTone,
} from '@/components/ds';
import {
  DispatchExpeditionModal,
  type DispatchTargetInfo,
} from './DispatchExpeditionModal';
import { usePolis } from './PolisProvider';
import { SafeMarkdown } from './SafeMarkdown';
import type {
  ExpeditionMissionType,
  MapApiResponse,
  MapTerritoryView,
  TerritoryBonusView,
} from './military-types';

type AllianceTabId =
  | 'overview'
  | 'members'
  | 'diplomacy'
  | 'territories'
  | 'treasury';

type DirectoryAlliance = {
  id: string;
  name: string;
  tag: string;
  bannerKey: string;
  founderUserId: string;
  memberCount: number;
  isOwnAlliance: boolean;
  createdAt: string;
};

type AllianceDirectoryResponse = {
  alliances: DirectoryAlliance[];
  ownAlliance: {
    allianceId: string;
    role: AllianceRole;
    joinedAt: string;
  } | null;
};

type AllianceDetailResponse = {
  id: string;
  name: string;
  tag: string;
  descriptionMd: string;
  bannerKey: string;
  founderUserId: string;
  isMember: boolean;
  viewerRole: AllianceRole | null;
  treasury: Record<CoreResourceKey, number> | null;
  members: Array<{
    id: string;
    userId: string;
    username: string;
    god: GodType;
    role: AllianceRole;
    joinedAt: string;
  }>;
  diplomacy: Array<{
    id: string;
    allianceId: string;
    allianceName: string;
    allianceTag: string;
    status: DiplomacyStatus;
    declaredByAllianceId: string;
    updatedAt: string;
  }>;
  territories: Array<{
    id: string;
    realm: RealmType;
    q: number;
    r: number;
    type: 'SACRED_SHRINE' | 'REALM_BASTION';
    nameKey: string;
    bonus: TerritoryBonusView;
    capturedAt: string | null;
  }>;
  applications: Array<{
    id: string;
    userId: string;
    username: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
  sacGroups: Array<{
    id: string;
    missionType: SacMissionType;
    targetType: SacTargetType;
    targetId: string;
    targetRealm: RealmType;
    targetQ: number;
    targetR: number;
    windowArrivesAt: string;
    status: string;
    creatorUserId: string;
  }>;
  createdAt: string;
};

type SacGroupDetail = {
  id: string;
  allianceId: string;
  creatorUserId: string;
  missionType: SacMissionType;
  targetType: SacTargetType;
  targetId: string;
  targetRealm: RealmType;
  targetQ: number;
  targetR: number;
  windowArrivesAt: string;
  status: string;
  createdAt: string;
  participants: Array<{
    expeditionId: string;
    userId: string;
    username: string;
    missionType: string;
    status: string;
    arrivesAt: string;
  }>;
};

const CORE_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

const BANNER_PRESETS: ReadonlyArray<{
  key: string;
  bg: string;
  border: string;
  accent: string;
}> = [
  { key: 'default', bg: '#1D2634', border: '#C6A156', accent: '#E3C888' },
  { key: 'crimson', bg: '#301A1D', border: '#B55358', accent: '#E3C888' },
  { key: 'aegean', bg: '#162835', border: '#5E8EB0', accent: '#8FB8D4' },
  { key: 'laurel', bg: '#1A2B22', border: '#68997A', accent: '#E3C888' },
  { key: 'tyrian', bg: '#271E30', border: '#9474AB', accent: '#E3C888' },
  { key: 'bronze', bg: '#2C2217', border: '#C28E48', accent: '#E6DFCE' },
];

function bannerMeta(key: string) {
  return BANNER_PRESETS.find((b) => b.key === key) ?? BANNER_PRESETS[0];
}

function roleTone(role: AllianceRole): MineralTone {
  switch (role) {
    case 'FOUNDER':
      return 'gold';
    case 'LEADER':
      return 'ochre';
    case 'OFFICER':
      return 'lapis';
    case 'MEMBER':
      return 'pewter';
  }
}

function dipTone(status: DiplomacyStatus): MineralTone {
  switch (status) {
    case 'ALLY':
      return 'olive';
    case 'NAP':
      return 'lapis';
    case 'WAR':
      return 'terracotta';
  }
}

function fmtCountdown(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

function AllianceBannerEmblem({
  bannerKey,
  tag,
  size = 'md',
}: {
  bannerKey: string;
  tag: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const meta = bannerMeta(bannerKey);
  const dim =
    size === 'lg'
      ? 'w-14 h-16 text-sm'
      : size === 'sm'
      ? 'w-9 h-10 text-[10px]'
      : 'w-11 h-13 text-xs';
  return (
    <div
      style={{
        backgroundColor: meta.bg,
        borderColor: meta.border,
        color: meta.accent,
        clipPath: 'polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)',
      }}
      className={`${dim} border-2 flex items-center justify-center font-semibold tracking-[0.06em] shrink-0 select-none`}
    >
      <span className="ds-num -mt-1">{tag.slice(0, 4)}</span>
    </div>
  );
}

export function AllianceCockpit() {
  const tAll = useTranslations('alliance');
  const tMap = useTranslations('map');
  const tMil = useTranslations('military');
  const tRealms = useTranslations('realms');
  const tGods = useTranslations('gods');
  const tRes = useTranslations('resources');
  const tCommon = useTranslations('common');

  const { snapshot, liveResources, nowMs, refreshSnapshot, pushToast } = usePolis();

  const [tab, setTab] = useState<AllianceTabId>('overview');
  const [directory, setDirectory] = useState<AllianceDirectoryResponse | null>(null);
  const [detail, setDetail] = useState<AllianceDetailResponse | null>(null);
  const [sacGroups, setSacGroups] = useState<SacGroupDetail[]>([]);
  const [mapSeed, setMapSeed] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create Alliance form
  const [createName, setCreateName] = useState('');
  const [createTag, setCreateTag] = useState('');
  const [createBanner, setCreateBanner] = useState('default');
  const [createDesc, setCreateDesc] = useState('');
  const [createPreview, setCreatePreview] = useState(false);

  // Apply modal state
  const [applyTarget, setApplyTarget] = useState<DirectoryAlliance | null>(null);
  const [applyMessage, setApplyMessage] = useState('');

  // Charter Edit state
  const [editingCharter, setEditingCharter] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [editBanner, setEditBanner] = useState('default');
  const [editPreview, setEditPreview] = useState(false);

  // Diplomacy form state
  const [dipTargetId, setDipTargetId] = useState('');
  const [dipStatus, setDipStatus] = useState<DiplomacyStatus | 'NEUTRAL'>('ALLY');

  // Treasury form state
  const [contrib, setContrib] = useState<Record<CoreResourceKey, number>>({
    wood: 0,
    stone: 0,
    grain: 0,
    gold: 0,
  });

  // SAC Creation state
  const [sacMission, setSacMission] = useState<SacMissionType>('ATTACK_SAC');
  const [sacTargetType, setSacTargetType] = useState<SacTargetType>('territory');
  const [sacRealm, setSacRealm] = useState<RealmType>(snapshot.realm);
  const [sacTerritories, setSacTerritories] = useState<MapTerritoryView[]>([]);
  const [sacTargetId, setSacTargetId] = useState('');
  const [sacLeadMinutes, setSacLeadMinutes] = useState(60);

  // Join SAC dispatch modal state
  const [dispatchState, setDispatchState] = useState<{
    target: DispatchTargetInfo;
    mission: ExpeditionMissionType;
  } | null>(null);

  const resolveError = useCallback(
    (payload: { code?: string; error?: string } | null | undefined) => {
      if (payload?.code && tAll.has(`errors.${payload.code}`)) {
        return tAll(`errors.${payload.code}`);
      }
      return payload?.error || tAll('errors.GENERIC');
    },
    [tAll]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const dirRes = await fetch('/api/alliances', { cache: 'no-store' });
      if (!dirRes.ok) {
        setErrorMsg(tAll('errors.GENERIC'));
        return;
      }
      const dirData = (await dirRes.json()) as AllianceDirectoryResponse;
      setDirectory(dirData);

      if (dirData.ownAlliance) {
        const aid = dirData.ownAlliance.allianceId;
        const [detRes, sacRes] = await Promise.all([
          fetch(`/api/alliances/${encodeURIComponent(aid)}`, {
            cache: 'no-store',
          }),
          fetch(`/api/alliances/${encodeURIComponent(aid)}/sac`, {
            cache: 'no-store',
          }),
        ]);
        if (detRes.ok) {
          const detData = (await detRes.json()) as AllianceDetailResponse;
          setDetail(detData);
          setEditDesc(detData.descriptionMd);
          setEditBanner(detData.bannerKey);
        }
        if (sacRes.ok) {
          const sacData = (await sacRes.json()) as { sacGroups: SacGroupDetail[] };
          setSacGroups(sacData.sacGroups ?? []);
        }
      } else {
        setDetail(null);
        setSacGroups([]);
      }
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setLoading(false);
    }
  }, [tAll]);

  useEffect(() => {
    let active = true;
    fetch('/api/alliances', { cache: 'no-store' })
      .then(async (dirRes) => {
        if (!active) return;
        if (!dirRes.ok) {
          setErrorMsg(tAll('errors.GENERIC'));
          setLoading(false);
          return;
        }
        const dirData = (await dirRes.json()) as AllianceDirectoryResponse;
        if (!active) return;
        setDirectory(dirData);

        if (dirData.ownAlliance) {
          const aid = dirData.ownAlliance.allianceId;
          const [detRes, sacRes] = await Promise.all([
            fetch(`/api/alliances/${encodeURIComponent(aid)}`, {
              cache: 'no-store',
            }),
            fetch(`/api/alliances/${encodeURIComponent(aid)}/sac`, {
              cache: 'no-store',
            }),
          ]);
          if (!active) return;
          if (detRes.ok) {
            const detData = (await detRes.json()) as AllianceDetailResponse;
            setDetail(detData);
            setEditDesc(detData.descriptionMd);
            setEditBanner(detData.bannerKey);
          }
          if (sacRes.ok) {
            const sacData = (await sacRes.json()) as {
              sacGroups: SacGroupDetail[];
            };
            setSacGroups(sacData.sacGroups ?? []);
          }
        } else {
          setDetail(null);
          setSacGroups([]);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg(tAll('errors.GENERIC'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tAll]);

  // Load realm territories & mapSeed for SAC creation & canonical coords
  useEffect(() => {
    let active = true;
    fetch(`/api/map?realm=${encodeURIComponent(sacRealm)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as MapApiResponse;
        if (!active) return;
        setMapSeed(data.mapSeed);
        setSacTerritories(data.territories ?? []);
        setSacTargetId((prev) => {
          if (sacTargetType !== 'territory') return prev;
          if (prev && (data.territories ?? []).some((t) => t.id === prev)) {
            return prev;
          }
          return data.territories?.[0]?.id ?? '';
        });
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, [sacRealm, sacTargetType]);

  const hegemonRealms = useMemo(() => {
    if (!detail) return [];
    return detail.territories
      .filter((t) => t.type === 'REALM_BASTION')
      .map((t) => t.realm);
  }, [detail]);

  const otherAlliances = useMemo(() => {
    if (!directory || !detail) return [];
    return directory.alliances.filter((a) => a.id !== detail.id);
  }, [detail, directory]);

  const viewerRole = detail?.viewerRole ?? null;
  const canEdit = Boolean(
    viewerRole && canAllianceRolePerform(viewerRole, 'editProfile')
  );
  const canManageApps = Boolean(
    viewerRole && canAllianceRolePerform(viewerRole, 'manageApplications')
  );
  const canManageDiplomacy = Boolean(
    viewerRole && canAllianceRolePerform(viewerRole, 'manageDiplomacy')
  );
  const canCreateSac = Boolean(
    viewerRole && canAllianceRolePerform(viewerRole, 'createSac')
  );

  const handleCreateAlliance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/alliances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createName.trim(),
          tag: createTag.trim().toUpperCase(),
          bannerKey: createBanner,
          descriptionMd: createDesc,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tAll('toasts.created'), 'success');
      setCreateName('');
      setCreateTag('');
      setCreateDesc('');
      await loadAll();
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async () => {
    if (!applyTarget || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/alliances/${encodeURIComponent(applyTarget.id)}/apply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: applyMessage.trim() }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tAll('toasts.applied', { name: applyTarget.name }), 'success');
      setApplyTarget(null);
      setApplyMessage('');
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCharter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/alliances/${encodeURIComponent(detail.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          descriptionMd: editDesc,
          bannerKey: editBanner,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tAll('toasts.charterSaved'), 'success');
      setEditingCharter(false);
      await loadAll();
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleReviewApp = async (
    appId: string,
    decision: 'ACCEPT' | 'REJECT'
  ) => {
    if (!detail || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/alliances/${encodeURIComponent(detail.id)}/applications/${encodeURIComponent(appId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(
        decision === 'ACCEPT'
          ? tAll('toasts.appAccepted')
          : tAll('toasts.appRejected'),
        'success'
      );
      await loadAll();
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleMemberAction = async (
    memberId: string,
    action: 'SET_ROLE' | 'KICK' | 'LEAVE',
    role?: AllianceRole
  ) => {
    if (!detail || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/alliances/${encodeURIComponent(detail.id)}/members/${encodeURIComponent(memberId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(role ? { action, role } : { action }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(
        action === 'LEAVE'
          ? tAll('toasts.leftAlliance')
          : action === 'KICK'
          ? tAll('toasts.memberKicked')
          : tAll('toasts.roleUpdated'),
        'success'
      );
      await loadAll();
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleSetDiplomacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !dipTargetId || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/alliances/${encodeURIComponent(detail.id)}/diplomacy`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetAllianceId: dipTargetId,
            status: dipStatus,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tAll('toasts.diplomacyUpdated'), 'success');
      await loadAll();
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSac = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !sacTargetId.trim() || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const windowArrivesAt = new Date(
        Date.now() + Math.max(5, Math.min(72 * 60, sacLeadMinutes)) * 60_000
      ).toISOString();

      const res = await fetch(
        `/api/alliances/${encodeURIComponent(detail.id)}/sac`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            missionType: sacMission,
            targetType: sacTargetType,
            targetId: sacTargetId.trim(),
            windowArrivesAt,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tAll('toasts.sacCreated'), 'success');
      await loadAll();
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || busy) return;
    const total = contrib.wood + contrib.stone + contrib.grain + contrib.gold;
    if (total <= 0) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/alliances/${encodeURIComponent(detail.id)}/treasury`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            polisId: snapshot.id,
            wood: contrib.wood,
            stone: contrib.stone,
            grain: contrib.grain,
            gold: contrib.gold,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(resolveError(data));
        return;
      }
      pushToast(tAll('toasts.treasuryContributed'), 'success');
      setContrib({ wood: 0, stone: 0, grain: 0, gold: 0 });
      await Promise.all([loadAll(), refreshSnapshot()]);
    } catch {
      setErrorMsg(tAll('errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinSac = (group: SacGroupDetail) => {
    const isCrossRealm = group.targetRealm !== snapshot.realm;
    let islandId = '00';
    let islandName: string | null = null;
    let terrain: DispatchTargetInfo['terrain'] = 'PLAINS';
    if (mapSeed) {
      const grid = generateRealmGrid(mapSeed, group.targetRealm);
      const tile = grid.find(
        (t) => t.q === group.targetQ && t.r === group.targetR
      );
      if (tile) {
        islandId = tile.islandId;
        islandName = tile.islandName;
        terrain = tile.terrain;
      }
    }

    const baseTarget: DispatchTargetInfo =
      group.targetType === 'territory'
        ? {
            kind: 'territory',
            territoryId: group.targetId,
            sacGroupId: group.id,
            sacWindowArrivesAt: group.windowArrivesAt,
            realm: group.targetRealm,
            islandId,
            islandName,
            q: group.targetQ,
            r: group.targetR,
            terrain,
            isSameIslandAsOrigin: !isCrossRealm && islandId !== '00',
            isCrossRealm,
          }
        : {
            kind: 'polis',
            polisId: group.targetId,
            sacGroupId: group.id,
            sacWindowArrivesAt: group.windowArrivesAt,
            realm: group.targetRealm,
            islandId,
            islandName,
            q: group.targetQ,
            r: group.targetR,
            terrain,
            isSameIslandAsOrigin: !isCrossRealm && islandId !== '00',
            isCrossRealm,
          };

    setDispatchState({
      mission: group.missionType,
      target: baseTarget,
    });
  };

  const renderBonusPills = (bonus: TerritoryBonusView) => {
    const pills: string[] = [];
    if (bonus.faithProductionMul && bonus.faithProductionMul > 1) {
      pills.push(`${tRes('faith')} +${Math.round((bonus.faithProductionMul - 1) * 100)}%`);
    }
    if (bonus.woodProductionMul && bonus.woodProductionMul > 1) {
      pills.push(`${tRes('wood')} +${Math.round((bonus.woodProductionMul - 1) * 100)}%`);
    }
    if (bonus.stoneProductionMul && bonus.stoneProductionMul > 1) {
      pills.push(`${tRes('stone')} +${Math.round((bonus.stoneProductionMul - 1) * 100)}%`);
    }
    if (bonus.grainProductionMul && bonus.grainProductionMul > 1) {
      pills.push(`${tRes('grain')} +${Math.round((bonus.grainProductionMul - 1) * 100)}%`);
    }
    if (bonus.goldProductionMul && bonus.goldProductionMul > 1) {
      pills.push(`${tRes('gold')} +${Math.round((bonus.goldProductionMul - 1) * 100)}%`);
    }
    if (bonus.expeditionAttackMul && bonus.expeditionAttackMul > 1) {
      pills.push(
        `${tMap('territoryDrawer.bonusLabels.attack')} +${Math.round((bonus.expeditionAttackMul - 1) * 100)}%`
      );
    }
    if (bonus.wallDefenseMul && bonus.wallDefenseMul > 1) {
      pills.push(
        `${tMap('territoryDrawer.bonusLabels.wallDefense')} +${Math.round((bonus.wallDefenseMul - 1) * 100)}%`
      );
    }
    return pills;
  };

  if (loading && !directory) {
    return (
      <Surface tier="frame" elevation="surface" className="p-6 text-sm text-[var(--ds-gold-bright)]">
        {tCommon('loading')}
      </Surface>
    );
  }

  return (
    <div className="space-y-4 max-w-6xl w-full mx-auto pb-6">
      {/* Header */}
      <Surface tier="frame" elevation="surface" className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            {detail ? (
              <AllianceBannerEmblem
                bannerKey={detail.bannerKey}
                tag={detail.tag}
                size="lg"
              />
            ) : (
              <div className="w-12 h-12 rounded-[2px] border border-[var(--ds-border-gilded)] bg-[var(--ds-recessed)] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-[var(--ds-gold)]" />
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {detail ? tAll('eyebrowMember') : tAll('eyebrow')}
              </div>
              <h1 className="ds-display text-2xl sm:text-3xl text-[var(--ds-ink)] leading-tight truncate">
                {detail ? `[${detail.tag}] ${detail.name}` : tAll('title')}
              </h1>
              <p className="ds-body text-xs sm:text-sm text-[var(--ds-ink-muted)]">
                {detail
                  ? tAll('memberCount', { count: detail.members.length })
                  : tAll('subtitle')}
              </p>

              {detail && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {detail.viewerRole && (
                    <Badge tone={roleTone(detail.viewerRole)} dot>
                      {tAll(`roles.${detail.viewerRole}`)}
                    </Badge>
                  )}
                  {hegemonRealms.map((rId) => (
                    <Badge key={rId} tone="gold">
                      <Crown className="w-3 h-3" />
                      <span>
                        {tAll('hegemonBadge', { realm: tRealms(rId) })}
                      </span>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            disabled={loading}
            onClick={() => void loadAll()}
            className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{tCommon('refresh')}</span>
          </Button>
        </div>
      </Surface>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs sm:text-sm text-[var(--ds-terracotta-soft)] flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* UNALLIED VIEW: Create Alliance + Directory */}
      {!detail && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Create Alliance */}
          <Surface tier="gilded" elevation="surface" ornate className="lg:col-span-5 p-5 space-y-4">
            <div className="space-y-1">
              <div className="ds-eyebrow text-[var(--ds-gold)]">
                {tAll('create.eyebrow')}
              </div>
              <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                {tAll('create.title')}
              </h2>
              <p className="text-xs text-[var(--ds-ink-subtle)]">
                {tAll('create.subtitle')}
              </p>
            </div>

            <form onSubmit={handleCreateAlliance} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <TextInput
                    label={tAll('create.nameLabel')}
                    required
                    minLength={3}
                    maxLength={40}
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder={tAll('create.namePlaceholder')}
                  />
                </div>
                <TextInput
                  label={tAll('create.tagLabel')}
                  required
                  minLength={2}
                  maxLength={6}
                  value={createTag}
                  onChange={(e) => setCreateTag(e.target.value.toUpperCase())}
                  placeholder={tAll('create.tagPlaceholder')}
                  className="ds-num uppercase"
                />
              </div>

              <div className="space-y-1.5">
                <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                  {tAll('create.bannerLabel')}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {BANNER_PRESETS.map((b) => {
                    const active = createBanner === b.key;
                    return (
                      <button
                        key={b.key}
                        type="button"
                        onClick={() => setCreateBanner(b.key)}
                        aria-pressed={active}
                        className={`min-h-[44px] px-2.5 py-1 rounded-[2px] border flex items-center gap-2 cursor-pointer transition-colors ${
                          active
                            ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)]'
                            : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] hover:border-[var(--ds-border-frame)]'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-[1px] border"
                          style={{ backgroundColor: b.bg, borderColor: b.border }}
                        />
                        <span className="text-[11px] font-medium text-[var(--ds-ink-muted)]">
                          {tAll(`banners.${b.key}`)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="ds-eyebrow text-[var(--ds-ink-muted)]">
                    {tAll('create.descLabel')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatePreview((v) => !v)}
                    className="text-[11px] font-semibold text-[var(--ds-gold-bright)] hover:text-[var(--ds-ink)] cursor-pointer min-h-[32px] px-1"
                  >
                    {createPreview ? tAll('charter.writeTab') : tAll('charter.previewTab')}
                  </button>
                </div>
                {createPreview ? (
                  <div className="min-h-[112px] p-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)]">
                    <SafeMarkdown markdown={createDesc} />
                  </div>
                ) : (
                  <textarea
                    rows={4}
                    maxLength={10000}
                    value={createDesc}
                    onChange={(e) => setCreateDesc(e.target.value)}
                    placeholder={tAll('create.descPlaceholder')}
                    className="w-full p-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-subtle)] outline-none focus:border-[var(--ds-border-gilded)]"
                  />
                )}
                <p className="text-[11px] text-[var(--ds-ink-subtle)]">
                  {tAll('charter.markdownHint')}
                </p>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={busy}
                className="w-full min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                <span>{tAll('create.submitCta')}</span>
              </Button>
            </form>
          </Surface>

          {/* Directory */}
          <Surface tier="frame" elevation="surface" className="lg:col-span-7 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="ds-eyebrow text-[var(--ds-gold)]">
                  {tAll('directory.eyebrow')}
                </div>
                <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                  {tAll('directory.title')}
                </h2>
              </div>
              <Badge tone="pewter">
                {tAll('directory.count', {
                  count: directory?.alliances.length ?? 0,
                })}
              </Badge>
            </div>

            {!directory || directory.alliances.length === 0 ? (
              <div className="p-6 text-center rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-sm text-[var(--ds-ink-subtle)]">
                {tAll('directory.empty')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {directory.alliances.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AllianceBannerEmblem
                        bannerKey={a.bannerKey}
                        tag={a.tag}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="ds-title text-lg text-[var(--ds-ink)] truncate">
                            {a.name}
                          </span>
                          <Badge tone="gold">{`[${a.tag}]`}</Badge>
                        </div>
                        <div className="ds-num text-xs text-[var(--ds-ink-subtle)]">
                          {tAll('memberCount', { count: a.memberCount })}
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setApplyTarget(a);
                        setApplyMessage('');
                      }}
                      className="min-h-[44px] sm:min-h-[36px]"
                    >
                      <ScrollText className="w-3.5 h-3.5" />
                      <span>{tAll('directory.applyCta')}</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        </div>
      )}

      {/* ALLIED VIEW: Tabbed Alliance Cockpit */}
      {detail && (
        <div className="space-y-4">
          <Surface tier="frame" elevation="surface" className="px-3 pt-1">
            <Tabs<AllianceTabId>
              ariaLabel={tAll('tabsAria')}
              activeId={tab}
              onChange={setTab}
              items={[
                { id: 'overview', label: tAll('tabs.overview') },
                {
                  id: 'members',
                  label: tAll('tabs.members'),
                  count: detail.members.length + detail.applications.length,
                },
                {
                  id: 'diplomacy',
                  label: tAll('tabs.diplomacy'),
                  count: detail.diplomacy.length,
                },
                {
                  id: 'territories',
                  label: tAll('tabs.territories'),
                  count: detail.territories.length + sacGroups.filter((g) => g.status === 'OPEN').length,
                },
                { id: 'treasury', label: tAll('tabs.treasury') },
              ]}
            />
          </Surface>

          {/* TAB 1: Overview / Sanitized Markdown Charter */}
          {tab === 'overview' && (
            <Surface tier="gilded" elevation="surface" className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ds-border-hairline)] pb-3">
                <div className="flex items-center gap-2">
                  <ScrollText className="w-4 h-4 text-[var(--ds-gold)]" />
                  <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                    {tAll('charter.title')}
                  </h2>
                </div>
                {canEdit && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditingCharter((v) => !v);
                      setEditDesc(detail.descriptionMd);
                      setEditBanner(detail.bannerKey);
                      setEditPreview(false);
                    }}
                    className="min-h-[44px] sm:min-h-[36px]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>
                      {editingCharter
                        ? tCommon('cancel')
                        : tAll('charter.editCta')}
                    </span>
                  </Button>
                )}
              </div>

              {editingCharter ? (
                <form onSubmit={handleSaveCharter} className="space-y-4">
                  <div className="space-y-1.5">
                    <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                      {tAll('create.bannerLabel')}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {BANNER_PRESETS.map((b) => {
                        const active = editBanner === b.key;
                        return (
                          <button
                            key={b.key}
                            type="button"
                            onClick={() => setEditBanner(b.key)}
                            aria-pressed={active}
                            className={`min-h-[44px] px-2.5 py-1 rounded-[2px] border flex items-center gap-2 cursor-pointer transition-colors ${
                              active
                                ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)]'
                                : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)]'
                            }`}
                          >
                            <span
                              className="w-4 h-4 rounded-[1px] border"
                              style={{ backgroundColor: b.bg, borderColor: b.border }}
                            />
                            <span className="text-[11px] font-medium text-[var(--ds-ink-muted)]">
                              {tAll(`banners.${b.key}`)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="ds-eyebrow text-[var(--ds-ink-muted)]">
                        {tAll('create.descLabel')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditPreview((v) => !v)}
                        className="text-[11px] font-semibold text-[var(--ds-gold-bright)] cursor-pointer min-h-[32px]"
                      >
                        {editPreview ? tAll('charter.writeTab') : tAll('charter.previewTab')}
                      </button>
                    </div>
                    {editPreview ? (
                      <div className="min-h-[160px] p-4 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)]">
                        <SafeMarkdown markdown={editDesc} />
                      </div>
                    ) : (
                      <textarea
                        rows={7}
                        maxLength={10000}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full p-3.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                      />
                    )}
                    <p className="text-[11px] text-[var(--ds-ink-subtle)]">
                      {tAll('charter.markdownHint')}
                    </p>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      loading={busy}
                      className="min-h-[44px]"
                    >
                      <Check className="w-4 h-4" />
                      <span>{tCommon('save')}</span>
                    </Button>
                  </div>
                </form>
              ) : detail.descriptionMd.trim() ? (
                <div className="p-4 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-hairline)]">
                  <SafeMarkdown markdown={detail.descriptionMd} />
                </div>
              ) : (
                <p className="text-sm text-[var(--ds-ink-subtle)] italic">
                  {tAll('charter.empty')}
                </p>
              )}
            </Surface>
          )}

          {/* TAB 2: Members & Applications */}
          {tab === 'members' && (
            <div className="space-y-4">
              {canManageApps && detail.applications.length > 0 && (
                <Surface tier="gilded" elevation="surface" className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="ds-title text-xl text-[var(--ds-gold-bright)]">
                      {tAll('applications.title')}
                    </h2>
                    <Badge tone="ochre">{detail.applications.length}</Badge>
                  </div>
                  <div className="space-y-2.5">
                    {detail.applications.map((app) => (
                      <div
                        key={app.id}
                        className="p-3.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-recessed)] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="font-semibold text-sm text-[var(--ds-ink)]">
                            {app.username}
                          </div>
                          {app.message && (
                            <div className="text-xs text-[var(--ds-ink-muted)]">
                              <SafeMarkdown markdown={app.message} />
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleReviewApp(app.id, 'ACCEPT')}
                            className="min-h-[44px] sm:min-h-[36px]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{tAll('applications.accept')}</span>
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleReviewApp(app.id, 'REJECT')}
                            className="min-h-[44px] sm:min-h-[36px]"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>{tAll('applications.reject')}</span>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Surface>
              )}

              <Surface tier="frame" elevation="surface" className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                    {tAll('members.title')}
                  </h2>
                  {viewerRole && viewerRole !== 'FOUNDER' && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleMemberAction('self', 'LEAVE')}
                      className="min-h-[44px] sm:min-h-[36px]"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{tAll('members.leaveCta')}</span>
                    </Button>
                  )}
                </div>

                <div className="space-y-2">
                  {detail.members.map((m) => {
                    const assignableRoles: AllianceRole[] = viewerRole
                      ? (['LEADER', 'OFFICER', 'MEMBER'] as AllianceRole[]).filter(
                          (r) =>
                            r !== m.role &&
                            canChangeAllianceRole(viewerRole, m.role, r)
                        )
                      : [];
                    const canKick = Boolean(
                      viewerRole && canKickAllianceMember(viewerRole, m.role)
                    );
                    return (
                      <div
                        key={m.id}
                        className="p-3 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-semibold text-sm text-[var(--ds-ink)]">
                            {m.username}
                          </span>
                          <Badge tone={roleTone(m.role)}>
                            {tAll(`roles.${m.role}`)}
                          </Badge>
                          <span className="text-xs text-[var(--ds-ink-subtle)]">
                            {tGods(`${m.god}.name`)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {assignableRoles.map((nextRole) => (
                            <Button
                              key={nextRole}
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void handleMemberAction(m.id, 'SET_ROLE', nextRole)
                              }
                              className="min-h-[40px] sm:min-h-[32px] border border-[var(--ds-border-frame)] text-[11px]"
                            >
                              {tAll('members.setRoleCta', {
                                role: tAll(`roles.${nextRole}`),
                              })}
                            </Button>
                          ))}
                          {canKick && (
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleMemberAction(m.id, 'KICK')}
                              className="min-h-[40px] sm:min-h-[32px]"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>{tAll('members.kickCta')}</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Surface>
            </div>
          )}

          {/* TAB 3: Diplomacy */}
          {tab === 'diplomacy' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <Surface tier="frame" elevation="surface" className="lg:col-span-7 p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Handshake className="w-4 h-4 text-[var(--ds-gold)]" />
                  <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                    {tAll('diplomacy.title')}
                  </h2>
                </div>

                {detail.diplomacy.length === 0 ? (
                  <div className="p-5 text-center rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-sm text-[var(--ds-ink-subtle)]">
                    {tAll('diplomacy.empty')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {detail.diplomacy.map((d) => (
                      <div
                        key={d.id}
                        className="p-3 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-sm text-[var(--ds-ink)] truncate">
                            {d.allianceName}
                          </span>
                          {d.allianceTag && (
                            <Badge tone="gold">{`[${d.allianceTag}]`}</Badge>
                          )}
                        </div>
                        <Badge tone={dipTone(d.status)} dot>
                          {tAll(`diplomacy.statuses.${d.status}`)}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Surface>

              <Surface tier="gilded" elevation="surface" className="lg:col-span-5 p-5 space-y-4">
                <h2 className="ds-title text-xl text-[var(--ds-ink)]">
                  {tAll('diplomacy.declareTitle')}
                </h2>
                {!canManageDiplomacy ? (
                  <p className="text-xs text-[var(--ds-ink-subtle)]">
                    {tAll('diplomacy.leaderOnly')}
                  </p>
                ) : otherAlliances.length === 0 ? (
                  <p className="text-xs text-[var(--ds-ink-subtle)]">
                    {tAll('diplomacy.noOtherAlliances')}
                  </p>
                ) : (
                  <form onSubmit={handleSetDiplomacy} className="space-y-3">
                    <label className="block space-y-1.5">
                      <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                        {tAll('diplomacy.targetLabel')}
                      </span>
                      <select
                        required
                        value={dipTargetId}
                        onChange={(e) => setDipTargetId(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                      >
                        <option value="">{tAll('diplomacy.selectPlaceholder')}</option>
                        {otherAlliances.map((a) => (
                          <option key={a.id} value={a.id}>
                            [{a.tag}] {a.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1.5">
                      <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                        {tAll('diplomacy.statusLabel')}
                      </span>
                      <select
                        value={dipStatus}
                        onChange={(e) =>
                          setDipStatus(
                            e.target.value as DiplomacyStatus | 'NEUTRAL'
                          )
                        }
                        className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                      >
                        <option value="ALLY">{tAll('diplomacy.statuses.ALLY')}</option>
                        <option value="NAP">{tAll('diplomacy.statuses.NAP')}</option>
                        <option value="WAR">{tAll('diplomacy.statuses.WAR')}</option>
                        <option value="NEUTRAL">{tAll('diplomacy.statuses.NEUTRAL')}</option>
                      </select>
                    </label>

                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      loading={busy}
                      disabled={!dipTargetId}
                      className="w-full min-h-[44px]"
                    >
                      <Handshake className="w-4 h-4" />
                      <span>{tAll('diplomacy.submitCta')}</span>
                    </Button>
                  </form>
                )}
              </Surface>
            </div>
          )}

          {/* TAB 4: Territories & SAC */}
          {tab === 'territories' && (
            <div className="space-y-4">
              {/* Controlled Territories */}
              <Surface tier="frame" elevation="surface" className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flag className="w-4 h-4 text-[var(--ds-gold)]" />
                    <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                      {tAll('territories.title')}
                    </h2>
                  </div>
                  <Badge tone="gold">{detail.territories.length}</Badge>
                </div>

                {detail.territories.length === 0 ? (
                  <div className="p-5 text-center rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-sm text-[var(--ds-ink-subtle)]">
                    {tAll('territories.empty')}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {detail.territories.map((t) => {
                      const coord = formatCanonicalCoord({
                        realm: t.realm,
                        islandId: '00',
                        q: t.q,
                        r: t.r,
                      });
                      const pills = renderBonusPills(t.bonus);
                      return (
                        <div
                          key={t.id}
                          className="p-3.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-recessed)] space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  tone={
                                    t.type === 'REALM_BASTION' ? 'gold' : 'lapis'
                                  }
                                >
                                  {tMap(`poiTypes.${t.type}`)}
                                </Badge>
                                {t.type === 'REALM_BASTION' && (
                                  <Badge tone="gold">
                                    <Crown className="w-3 h-3" />
                                    <span>
                                      {tMap('territoryDrawer.hegemonBadge')}
                                    </span>
                                  </Badge>
                                )}
                              </div>
                              <div className="ds-title text-lg text-[var(--ds-ink)] mt-1">
                                {tMap.has(`poiNames.${t.nameKey}`)
                                  ? tMap(`poiNames.${t.nameKey}`)
                                  : tMap(`poiTypes.${t.type}`)}
                              </div>
                              <div className="ds-num text-xs text-[var(--ds-ink-subtle)]">
                                {tRealms(t.realm)} · ({t.q}, {t.r})
                              </div>
                            </div>

                            <Link
                              href={`/game/map?coord=${encodeURIComponent(coord)}`}
                              className="ds-btn ds-btn-ghost min-h-[38px] px-2.5 text-xs border border-[var(--ds-border-frame)] shrink-0"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>{tAll('territories.viewOnMap')}</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </div>

                          {pills.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {pills.map((p) => (
                                <Badge key={p} tone="olive">
                                  {p}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Surface>

              {/* SAC Operations & Create SAC */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <Surface tier="frame" elevation="surface" className="lg:col-span-7 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Swords className="w-4 h-4 text-[var(--ds-gold)]" />
                      <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                        {tAll('sac.title')}
                      </h2>
                    </div>
                    <Badge tone="lapis">
                      {sacGroups.filter((g) => g.status === 'OPEN').length}
                    </Badge>
                  </div>

                  {sacGroups.filter((g) => g.status === 'OPEN').length === 0 ? (
                    <div className="p-5 text-center rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-sm text-[var(--ds-ink-subtle)]">
                      {tAll('sac.empty')}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {sacGroups
                        .filter((g) => g.status === 'OPEN')
                        .map((g) => {
                          const remSec = Math.max(
                            0,
                            Math.round(
                              (new Date(g.windowArrivesAt).getTime() - nowMs) /
                                1000
                            )
                          );
                          return (
                            <div
                              key={g.id}
                              className="p-3.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-recessed)] space-y-2.5"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge
                                      tone={
                                        g.missionType === 'ATTACK_SAC'
                                          ? 'terracotta'
                                          : 'lapis'
                                      }
                                    >
                                      {tMil(`dispatchModal.missions.${g.missionType}`)}
                                    </Badge>
                                    <Badge tone="gold">
                                      {tAll('sac.windowEta', {
                                        time: fmtCountdown(remSec),
                                      })}
                                    </Badge>
                                  </div>
                                  <div className="ds-num text-xs text-[var(--ds-ink-muted)]">
                                    {tRealms(g.targetRealm)} · ({g.targetQ}, {g.targetR}) ·{' '}
                                    {g.windowArrivesAt.slice(11, 16)} UTC
                                  </div>
                                </div>

                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => handleJoinSac(g)}
                                  className="min-h-[44px] sm:min-h-[36px]"
                                >
                                  {g.missionType === 'ATTACK_SAC' ? (
                                    <Swords className="w-3.5 h-3.5" />
                                  ) : (
                                    <Shield className="w-3.5 h-3.5" />
                                  )}
                                  <span>{tAll('sac.joinCta')}</span>
                                </Button>
                              </div>

                              <div className="text-[11px] text-[var(--ds-ink-subtle)] flex flex-wrap items-center gap-1.5">
                                <span>
                                  {tAll('sac.participants', {
                                    count: g.participants.length,
                                  })}
                                </span>
                                {g.participants.map((p) => (
                                  <Badge key={p.expeditionId} tone="pewter">
                                    {p.username}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </Surface>

                <Surface tier="gilded" elevation="surface" className="lg:col-span-5 p-5 space-y-3">
                  <h2 className="ds-title text-xl text-[var(--ds-ink)]">
                    {tAll('sac.createTitle')}
                  </h2>
                  {!canCreateSac ? (
                    <p className="text-xs text-[var(--ds-ink-subtle)]">
                      {tAll('sac.officerOnly')}
                    </p>
                  ) : (
                    <form onSubmit={handleCreateSac} className="space-y-3">
                      <label className="block space-y-1.5">
                        <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                          {tAll('sac.missionLabel')}
                        </span>
                        <select
                          value={sacMission}
                          onChange={(e) =>
                            setSacMission(e.target.value as SacMissionType)
                          }
                          className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                        >
                          <option value="ATTACK_SAC">
                            {tMil('dispatchModal.missions.ATTACK_SAC')}
                          </option>
                          <option value="DEFEND_SAC">
                            {tMil('dispatchModal.missions.DEFEND_SAC')}
                          </option>
                        </select>
                      </label>

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block space-y-1.5">
                          <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                            {tAll('sac.targetTypeLabel')}
                          </span>
                          <select
                            value={sacTargetType}
                            onChange={(e) => {
                              setSacTargetType(e.target.value as SacTargetType);
                              setSacTargetId('');
                            }}
                            className="w-full min-h-[44px] px-2.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                          >
                            <option value="territory">
                              {tAll('sac.targetTypes.territory')}
                            </option>
                            <option value="polis">
                              {tAll('sac.targetTypes.polis')}
                            </option>
                          </select>
                        </label>

                        <label className="block space-y-1.5">
                          <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                            {tAll('sac.realmLabel')}
                          </span>
                          <select
                            value={sacRealm}
                            onChange={(e) => setSacRealm(e.target.value as RealmType)}
                            className="w-full min-h-[44px] px-2.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                          >
                            {REALM_IDS.map((rId) => (
                              <option key={rId} value={rId}>
                                {tRealms(rId)}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {sacTargetType === 'territory' ? (
                        <label className="block space-y-1.5">
                          <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                            {tAll('sac.targetLabel')}
                          </span>
                          <select
                            required
                            value={sacTargetId}
                            onChange={(e) => setSacTargetId(e.target.value)}
                            className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                          >
                            {sacTerritories.map((t) => (
                              <option key={t.id} value={t.id}>
                                {tMap.has(`poiNames.${t.nameKey}`)
                                  ? tMap(`poiNames.${t.nameKey}`)
                                  : tMap(`poiTypes.${t.type}`)}{' '}
                                ({t.q}, {t.r})
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <TextInput
                          label={tAll('sac.polisIdLabel')}
                          required
                          value={sacTargetId}
                          onChange={(e) => setSacTargetId(e.target.value)}
                          placeholder={tAll('sac.polisIdPlaceholder')}
                        />
                      )}

                      <TextInput
                        label={tAll('sac.leadMinutesLabel')}
                        type="number"
                        min={5}
                        max={4320}
                        step={5}
                        value={sacLeadMinutes}
                        onChange={(e) =>
                          setSacLeadMinutes(Math.max(5, Number(e.target.value) || 60))
                        }
                        className="ds-num"
                      />

                      <Button
                        type="submit"
                        variant="primary"
                        size="md"
                        loading={busy}
                        disabled={!sacTargetId.trim()}
                        className="w-full min-h-[44px]"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{tAll('sac.createCta')}</span>
                      </Button>
                    </form>
                  )}
                </Surface>
              </div>
            </div>
          )}

          {/* TAB 5: Treasury */}
          {tab === 'treasury' && detail.treasury && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <Surface tier="frame" elevation="surface" className="lg:col-span-6 p-5 space-y-4">
                <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                  {tAll('treasury.title')}
                </h2>
                <p className="text-xs text-[var(--ds-ink-subtle)]">
                  {tAll('treasury.subtitle')}
                </p>
                <div className="grid grid-cols-2 gap-3 ds-num">
                  {CORE_KEYS.map((key) => (
                    <div
                      key={key}
                      className="p-3.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-2 text-xs text-[var(--ds-ink-muted)]">
                        <ResourceIcon kind={key} size={18} />
                        <span>{tRes(key)}</span>
                      </span>
                      <span className="text-base font-bold text-[var(--ds-gold-bright)]">
                        {(detail.treasury?.[key] ?? 0).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </Surface>

              <Surface tier="gilded" elevation="surface" className="lg:col-span-6 p-5 space-y-4">
                <div>
                  <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
                    {tAll('treasury.contributeTitle')}
                  </h2>
                  <p className="text-xs text-[var(--ds-ink-subtle)] mt-0.5">
                    {tAll('treasury.fromPolis', { polis: snapshot.name })}
                  </p>
                </div>

                <form onSubmit={handleContribute} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    {CORE_KEYS.map((key) => {
                      const avail = Math.max(0, Math.floor(liveResources[key]));
                      return (
                        <label
                          key={key}
                          className="p-2.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="inline-flex items-center gap-1.5 text-[var(--ds-ink-muted)]">
                              <ResourceIcon kind={key} size={14} />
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
                            value={contrib[key]}
                            onChange={(e) => {
                              const next = Math.max(
                                0,
                                Math.min(avail, Math.floor(Number(e.target.value) || 0))
                              );
                              setContrib((prev) => ({ ...prev, [key]: next }));
                            }}
                            className="w-full min-h-[44px] sm:min-h-[36px] px-2.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-sm text-[var(--ds-ink)] ds-num text-right focus:outline-none focus:border-[var(--ds-gold)]"
                          />
                        </label>
                      );
                    })}
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={busy}
                    disabled={
                      contrib.wood + contrib.stone + contrib.grain + contrib.gold <= 0
                    }
                    className="w-full min-h-[44px]"
                  >
                    {tAll('treasury.submitCta')}
                  </Button>
                </form>
              </Surface>
            </div>
          )}
        </div>
      )}

      {/* Apply to Alliance Modal */}
      <Modal
        open={Boolean(applyTarget)}
        onClose={() => setApplyTarget(null)}
        size="md"
        eyebrow={tAll('directory.applyEyebrow')}
        title={
          applyTarget
            ? `[${applyTarget.tag}] ${applyTarget.name}`
            : tAll('directory.applyCta')
        }
        closeLabel={tCommon('close')}
        footer={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="md"
              onClick={() => setApplyTarget(null)}
              className="min-h-[44px]"
            >
              {tCommon('cancel')}
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={busy}
              onClick={() => void handleApply()}
              className="min-h-[44px]"
            >
              {tAll('directory.sendApplicationCta')}
            </Button>
          </div>
        }
      >
        <div className="space-y-2">
          <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
            {tAll('directory.messageLabel')}
          </span>
          <textarea
            rows={4}
            maxLength={500}
            value={applyMessage}
            onChange={(e) => setApplyMessage(e.target.value)}
            placeholder={tAll('directory.messagePlaceholder')}
            className="w-full p-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-subtle)] outline-none focus:border-[var(--ds-border-gilded)]"
          />
        </div>
      </Modal>

      {/* Join SAC Dispatch Modal */}
      <DispatchExpeditionModal
        target={dispatchState?.target ?? null}
        initialMission={dispatchState?.mission ?? 'ATTACK_SAC'}
        open={Boolean(dispatchState)}
        onClose={() => setDispatchState(null)}
        onDispatched={() => {
          void loadAll();
        }}
      />
    </div>
  );
}
