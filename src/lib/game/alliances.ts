import { z } from 'zod';

export const ALLIANCE_ROLES = ['FOUNDER', 'LEADER', 'OFFICER', 'MEMBER'] as const;
export const AllianceRoleSchema = z.enum(ALLIANCE_ROLES);
export type AllianceRole = z.infer<typeof AllianceRoleSchema>;

export const ALLIANCE_ROLE_RANK: Record<AllianceRole, number> = {
  FOUNDER: 4,
  LEADER: 3,
  OFFICER: 2,
  MEMBER: 1,
};

export const ALLIANCE_PERMISSIONS = {
  editProfile: ['FOUNDER', 'LEADER'],
  manageApplications: ['FOUNDER', 'LEADER', 'OFFICER'],
  kickMember: ['FOUNDER', 'LEADER', 'OFFICER'],
  manageRoles: ['FOUNDER', 'LEADER'],
  manageDiplomacy: ['FOUNDER', 'LEADER'],
  createSac: ['FOUNDER', 'LEADER', 'OFFICER'],
  cancelSac: ['FOUNDER', 'LEADER', 'OFFICER'],
  setTerritoryDoctrine: ['FOUNDER', 'LEADER', 'OFFICER'],
  withdrawTreasury: ['FOUNDER', 'LEADER'],
  disbandAlliance: ['FOUNDER'],
} as const satisfies Record<string, readonly AllianceRole[]>;

export type AlliancePermissionAction = keyof typeof ALLIANCE_PERMISSIONS;

export function canAllianceRolePerform(
  role: AllianceRole,
  action: AlliancePermissionAction
): boolean {
  const allowed: readonly AllianceRole[] = ALLIANCE_PERMISSIONS[action];
  return allowed.includes(role);
}

export function canKickAllianceMember(
  actorRole: AllianceRole,
  targetRole: AllianceRole
): boolean {
  if (!canAllianceRolePerform(actorRole, 'kickMember')) return false;
  if (targetRole === 'FOUNDER') return false;
  return ALLIANCE_ROLE_RANK[actorRole] > ALLIANCE_ROLE_RANK[targetRole];
}

export function canChangeAllianceRole(
  actorRole: AllianceRole,
  targetRole: AllianceRole,
  newRole: AllianceRole
): boolean {
  if (!canAllianceRolePerform(actorRole, 'manageRoles')) return false;
  if (targetRole === 'FOUNDER') return false;
  if (newRole === 'FOUNDER') return false;
  if (ALLIANCE_ROLE_RANK[actorRole] <= ALLIANCE_ROLE_RANK[targetRole]) return false;
  if (actorRole === 'LEADER' && newRole === 'LEADER') return false;
  return true;
}

export const DIPLOMACY_STATUSES = ['ALLY', 'NAP', 'WAR'] as const;
export const DiplomacyStatusSchema = z.enum(DIPLOMACY_STATUSES);
export type DiplomacyStatus = z.infer<typeof DiplomacyStatusSchema>;

export const AllianceNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(40)
  .regex(/^[\p{L}\p{N}\s'-]+$/u, 'Alliance name contains invalid characters');

export const AllianceTagSchema = z
  .string()
  .trim()
  .min(2)
  .max(6)
  .regex(/^[A-Za-z0-9]+$/, 'Alliance tag must be alphanumeric')
  .transform((val) => val.toUpperCase());

export const AllianceBannerKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[a-z0-9_-]+$/);

/**
 * Returns lexicographically ordered [allianceAId, allianceBId] for unique pair storage.
 */
export function canonicalAlliancePair(
  allianceIdA: string,
  allianceIdB: string
): [string, string] {
  if (!allianceIdA || !allianceIdB) {
    throw new Error('Alliance IDs are required');
  }
  if (allianceIdA === allianceIdB) {
    throw new Error('Cannot create diplomacy between an alliance and itself');
  }
  return allianceIdA < allianceIdB
    ? [allianceIdA, allianceIdB]
    : [allianceIdB, allianceIdA];
}

export function isFriendlyDiplomacy(status: DiplomacyStatus | null | undefined): boolean {
  return status === 'ALLY';
}

export function isNapDiplomacy(status: DiplomacyStatus | null | undefined): boolean {
  return status === 'NAP';
}

export function isWarDiplomacy(status: DiplomacyStatus | null | undefined): boolean {
  return status === 'WAR';
}

export const SAC_MISSION_TYPES = ['ATTACK_SAC', 'DEFEND_SAC'] as const;
export const SacMissionTypeSchema = z.enum(SAC_MISSION_TYPES);
export type SacMissionType = z.infer<typeof SacMissionTypeSchema>;

export const SAC_TARGET_TYPES = ['territory', 'polis'] as const;
export const SacTargetTypeSchema = z.enum(SAC_TARGET_TYPES);
export type SacTargetType = z.infer<typeof SacTargetTypeSchema>;

export const SAC_WINDOW_TOLERANCE_MS = 10 * 60 * 1000;
export const SAC_MAX_LEAD_TIME_MS = 72 * 60 * 60 * 1000;

export function isWithinSacWindow(
  arrivesAt: Date,
  windowArrivesAt: Date,
  toleranceMs: number = SAC_WINDOW_TOLERANCE_MS
): boolean {
  return Math.abs(arrivesAt.getTime() - windowArrivesAt.getTime()) <= toleranceMs;
}

export function validateSacJoinEligibility(params: {
  userAllianceId: string | null;
  sacAllianceId: string;
  diplomacyWithSacAlliance?: DiplomacyStatus | null;
  sacStatus: 'OPEN' | 'RESOLVED' | 'CANCELLED';
  expectedArrivalAt: Date;
  windowArrivesAt: Date;
  toleranceMs?: number;
}): { ok: true } | { ok: false; code: string; message: string } {
  if (params.sacStatus !== 'OPEN') {
    return {
      ok: false,
      code: 'SAC_NOT_OPEN',
      message: 'SAC group is no longer open',
    };
  }
  const sameAlliance =
    params.userAllianceId !== null && params.userAllianceId === params.sacAllianceId;
  const allied =
    params.userAllianceId !== null && isFriendlyDiplomacy(params.diplomacyWithSacAlliance);

  if (!sameAlliance && !allied) {
    return {
      ok: false,
      code: 'SAC_MEMBERSHIP_REQUIRED',
      message: 'Only members of the alliance or ALLY alliances can join this SAC',
    };
  }

  if (
    !isWithinSacWindow(
      params.expectedArrivalAt,
      params.windowArrivesAt,
      params.toleranceMs ?? SAC_WINDOW_TOLERANCE_MS
    )
  ) {
    return {
      ok: false,
      code: 'SAC_WINDOW_MISSED',
      message: 'Expedition arrival falls outside the SAC coordination window',
    };
  }

  return { ok: true };
}

export function validateSacWindowTimestamp(
  windowArrivesAt: Date,
  now: Date
): { ok: true } | { ok: false; code: string; message: string } {
  const deltaMs = windowArrivesAt.getTime() - now.getTime();
  if (!Number.isFinite(deltaMs) || deltaMs < 10_000) {
    return {
      ok: false,
      code: 'INVALID_SAC_WINDOW',
      message: 'SAC arrival window must be at least 10 seconds in the future',
    };
  }
  if (deltaMs > SAC_MAX_LEAD_TIME_MS) {
    return {
      ok: false,
      code: 'INVALID_SAC_WINDOW',
      message: 'SAC arrival window cannot exceed 72 hours from now',
    };
  }
  return { ok: true };
}
