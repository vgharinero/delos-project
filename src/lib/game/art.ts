import type { BuildingType, GodType } from '@/db/schema';

export type ResourceArtKey =
  | 'wood'
  | 'stone'
  | 'grain'
  | 'gold'
  | 'ambrosia'
  | 'workers'
  | 'joy'
  | 'faith';

export const RESOURCE_ART: Record<
  ResourceArtKey,
  { src: string; objectPosition: string }
> = {
  wood: { src: '/art/resources/wood.jpg', objectPosition: '50% 50%' },
  stone: { src: '/art/resources/stone.jpg', objectPosition: '50% 24%' },
  grain: { src: '/art/resources/grain.jpg', objectPosition: '50% 50%' },
  gold: { src: '/art/resources/gold.jpg', objectPosition: '50% 22%' },
  ambrosia: { src: '/art/resources/ambrosia.jpg', objectPosition: '50% 50%' },
  workers: { src: '/art/resources/workers.jpg', objectPosition: '50% 50%' },
  joy: { src: '/art/resources/joy.jpg', objectPosition: '50% 50%' },
  faith: { src: '/art/resources/faith.jpg', objectPosition: '50% 50%' },
};

export const GOD_PORTRAITS: Record<GodType, string> = {
  ZEUS: '/art/gods/zeus.jpg',
  POSEIDON: '/art/gods/poseidon.jpg',
  HADES: '/art/gods/hades.jpg',
  HERA: '/art/gods/hera.jpg',
  DEMETER: '/art/gods/demeter.jpg',
  HESTIA: '/art/gods/hestia.jpg',
};

export function getGodPortraitPath(god: GodType): string {
  return GOD_PORTRAITS[god];
}

// Future 5–6 mortal strategist/devotee avatars per God will live in /art/avatars/{god}_1.jpg..6.jpg.
// Until those are generated, players fall back to their Patron God's portrait.
export const PLAYER_AVATARS: Record<GodType, readonly string[]> = {
  ZEUS: [GOD_PORTRAITS.ZEUS],
  POSEIDON: [GOD_PORTRAITS.POSEIDON],
  HADES: [GOD_PORTRAITS.HADES],
  HERA: [GOD_PORTRAITS.HERA],
  DEMETER: [GOD_PORTRAITS.DEMETER],
  HESTIA: [GOD_PORTRAITS.HESTIA],
};

export function getPlayerAvatarPath(god: GodType, index = 0): string {
  const list = PLAYER_AVATARS[god];
  return list[index % list.length] ?? GOD_PORTRAITS[god];
}

const BUILDING_ART_MAP: Record<BuildingType, string> = {
  LUMBER_MILL: '/art/buildings/lumber_mill.jpg',
  STONE_QUARRY: '/art/buildings/stone_quarry.jpg',
  GRAIN_FARM: '/art/buildings/grain_farm.jpg',
  GOLD_MINE: '/art/buildings/gold_mine.jpg',
  AGORA: '/art/buildings/agora.jpg',
  HOUSING: '/art/buildings/agora.jpg',
  TEMPLE: '/art/buildings/temple.jpg',
  ACADEMY: '/art/buildings/temple.jpg',
  AMPHITHEATER: '/art/buildings/amphitheater.jpg',
  WAREHOUSE: '/art/buildings/warehouse.jpg',
  MARKET: '/art/buildings/warehouse.jpg',
  BARRACKS: '/art/buildings/barracks.jpg',
  SHIPYARD: '/art/buildings/shipyard.jpg',
  WALL: '/art/buildings/barracks.jpg',
};

export function getBuildingArtPath(type: BuildingType): string {
  return BUILDING_ART_MAP[type] ?? '/art/buildings/agora.jpg';
}
