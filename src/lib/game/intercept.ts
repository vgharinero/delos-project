import type { ExpeditionStatus } from '@/db/schema';
import type { HexTile } from './map-generator';
import { findHexPath, type AxialPoint } from './pathfinding';

export type InterceptTargetExpedition = {
  path: AxialPoint[];
  departedAt: Date;
  arrivesAt: Date;
  returnAt?: Date | null;
  status: ExpeditionStatus;
};

export type InterceptPlan = {
  hex: AxialPoint;
  interceptAt: Date;
  path: AxialPoint[];
  distance: number;
  travelDurationSeconds: number;
  waypointIndex: number;
};

export function computeInterceptPoint(
  originPolis: AxialPoint,
  targetExpedition: InterceptTargetExpedition,
  attackerSpeed: number,
  grid: HexTile[],
  options?: {
    now?: Date;
    isNaval?: boolean;
    baseSecondsPerHex?: number;
  }
): InterceptPlan | null {
  if (targetExpedition.status === 'COMPLETED') return null;
  const rawPath = targetExpedition.path;
  if (!Array.isArray(rawPath) || rawPath.length === 0) return null;

  const nowMs = (options?.now ?? targetExpedition.departedAt).getTime();
  const isNaval = Boolean(options?.isNaval);
  const baseSecondsPerHex =
    options?.baseSecondsPerHex ?? (isNaval ? 180 : 120);
  const speed = Math.max(0.1, attackerSpeed);
  const secondsPerHex = baseSecondsPerHex / speed;

  let legPath: AxialPoint[] = rawPath;
  let startMs = targetExpedition.departedAt.getTime();
  let endMs = targetExpedition.arrivesAt.getTime();

  if (targetExpedition.status === 'RETURNING') {
    legPath = [...rawPath].reverse();
    startMs = targetExpedition.arrivesAt.getTime();
    endMs = (targetExpedition.returnAt ?? targetExpedition.arrivesAt).getTime();
  } else if (targetExpedition.status === 'RECALLED') {
    legPath = rawPath;
    startMs = targetExpedition.departedAt.getTime();
    endMs = (targetExpedition.returnAt ?? targetExpedition.departedAt).getTime();
  }

  if (endMs <= nowMs) return null;

  const totalSteps = Math.max(1, legPath.length - 1);
  const totalLegMs = Math.max(1, endMs - startMs);

  for (let i = 0; i < legPath.length; i++) {
    const waypoint = legPath[i];
    const targetAtMs =
      legPath.length === 1
        ? endMs
        : Math.round(startMs + (totalLegMs * i) / totalSteps);

    // Cannot intercept in the past
    if (targetAtMs <= nowMs) continue;

    const route = findHexPath(grid, originPolis, waypoint, {
      hasShips: isNaval,
    });
    if (!route.ok) continue;

    const attackerTravelMs = Math.max(0, route.distance * secondsPerHex * 1000);
    if (nowMs + attackerTravelMs <= targetAtMs) {
      return {
        hex: { q: waypoint.q, r: waypoint.r },
        interceptAt: new Date(targetAtMs),
        path: route.path,
        distance: route.distance,
        travelDurationSeconds: Math.max(
          5,
          Math.round((targetAtMs - nowMs) / 1000)
        ),
        waypointIndex: i,
      };
    }
  }

  return null;
}
