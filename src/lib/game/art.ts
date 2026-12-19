import type { BuildingType } from '@/db/schema';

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

const BUILDING_ART_MAP: Record<BuildingType, string> = {
  LUMBER_MILL: '/art/buildings/lumber_mill.jpg',
  STONE_QUARRY: '/art/buildings/stone_quarry.jpg',
  GRAIN_FARM: '/art/buildings/grain_farm.jpg',
  GOLD_MINE: '/art/buildings/gold_mine.jpg',
  AGORA: '/art/buildings/agora.jpg',
  TEMPLE: '/art/buildings/temple.jpg',
  AMPHITHEATER: '/art/buildings/amphitheater.jpg',
  WAREHOUSE: '/art/buildings/warehouse.jpg',
  BARRACKS: '/art/buildings/barracks.jpg',
  SHIPYARD: '/art/buildings/shipyard.jpg',
};

export function getBuildingArtPath(type: BuildingType): string {
  return BUILDING_ART_MAP[type];
}
