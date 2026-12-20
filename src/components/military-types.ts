import type {
  BuildingType,
  DoctrineId,
  EraNumber,
  GodType,
  PoiType,
  RealmType,
} from '@/db/schema';
import type { CoreResourceKey, ResourceKey } from '@/lib/game/constants';
import type { TerrainType } from '@/lib/game/map-generator';
import type {
  DefenseId,
  DoctrineDefinition,
  MilitaryCost,
  MilitaryPrerequisites,
  UnitFamily,
  UnitId,
  UnitRole,
} from '@/lib/game/registries';
import type { AxialPoint } from '@/lib/game/pathfinding';

export type MilitaryUnitView = {
  id: UnitId;
  family: UnitFamily;
  role: UnitRole;
  building: BuildingType;
  minEra: EraNumber;
  isNaval: boolean;
  prerequisites: MilitaryPrerequisites;
  cost: MilitaryCost;
  trainTimeSeconds: number;
  workersCost: number;
  attack: number;
  defense: number;
  hp: number;
  speed: number;
  cargoCapacity: number;
  transportSlots: number;
  transportWeight: number;
  grainUpkeepPerHour: number;
  travelGrainPerHex: number;
  owned: number;
  unlocked: boolean;
  missingRequirements: string[];
  unitDurationSeconds: number;
  canAffordOne: boolean;
};

export type MilitaryDefenseView = {
  id: DefenseId;
  building: BuildingType;
  minEra: EraNumber;
  isCoastal: boolean;
  prerequisites: MilitaryPrerequisites;
  cost: MilitaryCost;
  buildTimeSeconds: number;
  attack: number;
  defense: number;
  hp: number;
  antiNavalMultiplier: number;
  antiLandMultiplier: number;
  rebuildRatio: number;
  owned: number;
  unlocked: boolean;
  missingRequirements: string[];
  unitDurationSeconds: number;
  canAffordOne: boolean;
};

export type MilitaryQueueItemView = {
  id: string;
  queueKind: 'unit' | 'defense';
  buildingId: string;
  entityId: string;
  quantity: number;
  completedCount: number;
  remainingCount: number;
  startedAt: string;
  unitDurationSeconds: number;
  completesAt: string;
};

export type MilitaryFleetCapacitySummary = {
  totalCargoCapacity: number;
  totalTransportSlots: number;
  usedTransportSlots: number;
  hasSufficientTransports: boolean;
  totalUnits: number;
  landUnitCount: number;
  navalUnitCount: number;
  warshipCount: number;
  transportCount: number;
  scoutShipCount: number;
  colonyShipCount: number;
  slowestSpeed: number;
  hasAnyNavalUnit: boolean;
};

export type MilitaryStateView = {
  polisId: string;
  realm: RealmType;
  era: EraNumber;
  defensiveDoctrine: DoctrineId;
  relics: number;
  resources: Record<ResourceKey, number>;
  armyWorkersUsed: number;
  armyGrainUpkeepPerHour: number;
  fleetCapacity: MilitaryFleetCapacitySummary;
  units: MilitaryUnitView[];
  defenses: MilitaryDefenseView[];
  doctrines: DoctrineDefinition[];
  queue: MilitaryQueueItemView[];
};

export type ExpeditionStatus =
  | 'OUTBOUND'
  | 'RETURNING'
  | 'RECALLED'
  | 'COMPLETED';

export type ExpeditionMissionType =
  | 'ATTACK_PVE'
  | 'EXPLORE_RUINS'
  | 'ATTACK_PVP'
  | 'RAID_PVP'
  | 'SPY'
  | 'COLONIZE'
  | 'DEPLOY'
  | 'INTERCEPT'
  | 'GARRISON'
  | 'CAPTURE_TERRITORY'
  | 'ATTACK_SAC'
  | 'DEFEND_SAC'
  | 'TRANSPORT'
  | 'ATTACK_TITAN';

export type TitanKeyView = 'kronos' | 'typhon' | 'atlas';
export type TitanStatusView = 'ANNOUNCED' | 'ACTIVE' | 'DEFEATED' | 'EXPIRED';

export type WorldTitanView = {
  id: string;
  titanKey: TitanKeyView;
  nameKey: string;
  realm: RealmType;
  q: number;
  r: number;
  maxHp: number;
  currentHp: number;
  startsAt: string;
  endsAt: string;
  status: TitanStatusView;
  rewardsDistributedAt: string | null;
  titleCosmeticId: string | null;
  rewardPool: {
    relics: number;
    ambrosia: number;
    glory: number;
  };
  createdAt: string;
};

export type TitanPlayerLeaderView = {
  rank: number;
  userId: string;
  username: string;
  god: GodType;
  equippedTitle: string | null;
  allianceTag: string | null;
  damage: number;
  attacksCount: number;
  updatedAt: string;
};

export type TitanAllianceLeaderView = {
  rank: number;
  allianceId: string;
  allianceTag: string;
  allianceName: string;
  totalDamage: number;
  attacksCount: number;
  membersCount: number;
};

export type TitansOverviewResponse = {
  currentTitan: WorldTitanView | null;
  recentTitans: WorldTitanView[];
  playerLeaderboard: TitanPlayerLeaderView[];
  allianceLeaderboard: TitanAllianceLeaderView[];
  myContribution: TitanPlayerLeaderView | null;
  myClaimedReward: {
    relicsAwarded: number;
    ambrosiaAwarded: number;
    titleUnlocked: string | null;
    claimedAt: string;
  } | null;
};

export type ExpeditionCargoInput = {
  wood?: number;
  stone?: number;
  grain?: number;
  gold?: number;
};

export type ColonizationTier = 'same_island' | 'cross_island' | 'cross_realm';

export type ColonizationSummaryView = {
  ownedPolisCount: number;
  polisCap: number;
  canColonizeMore: boolean;
  hasRealmCrossingRite: boolean;
};

export type EspionagePayloadView = {
  resources?: {
    wood: number;
    stone: number;
    grain: number;
    gold: number;
    faith: number;
  };
  units?: Partial<Record<UnitId, number>>;
  defenses?: Partial<Record<DefenseId, number>>;
  buildings?: Partial<Record<BuildingType, number>>;
  techs?: Record<string, number>;
  defensiveDoctrine?: DoctrineId;
};

export type EspionageReportView = {
  id: string;
  attackerUserId: string;
  attackerPolisId: string;
  defenderUserId: string;
  defenderPolisId: string;
  targetRealm: RealmType;
  targetQ: number;
  targetR: number;
  success: boolean;
  intelTier: 0 | 1 | 2 | 3;
  doctrineRevealed: boolean;
  payload: EspionagePayloadView;
  scoutsLost: number;
  shareToken: string | null;
  embedTag: string | null;
  role: 'attacker' | 'defender' | 'shared';
  createdAt: string;
};

export type OracleMovementView = {
  expeditionId: string;
  ownerUserId: string;
  ownerUsername: string | null;
  missionType: string;
  status: 'OUTBOUND' | 'RETURNING' | 'RECALLED';
  isNaval: boolean;
  originRealm: RealmType;
  targetRealm: RealmType;
  targetHex: AxialPoint;
  currentHex: AxialPoint;
  distance: number;
  departedAt: string;
  arrivesAt: string;
  returnAt: string | null;
};

export type OracleScanResponse = {
  polisId: string;
  realm: RealmType;
  q: number;
  r: number;
  oracleRange: number;
  movements: OracleMovementView[];
};

export type ExpeditionView = {
  id: string;
  userId: string;
  originPolisId: string;
  originRealm: RealmType;
  targetRealm: RealmType;
  targetQ: number;
  targetR: number;
  targetType: string;
  targetId: string | null;
  missionType: string;
  doctrine: DoctrineId;
  isNaval: boolean;
  path: AxialPoint[];
  departedAt: string;
  arrivesAt: string;
  returnAt: string | null;
  units: Partial<Record<UnitId, number>>;
  cargo: Partial<Record<CoreResourceKey | 'relics' | 'ambrosia', number>>;
  grainSpent: number;
  status: ExpeditionStatus;
  reportId: string | null;
  createdAt: string;
};

export type MapExpeditionView = {
  id: string;
  userId: string;
  originRealm: RealmType;
  targetRealm: RealmType;
  path: AxialPoint[];
  departedAt: string;
  arrivesAt: string;
  returnAt: string | null;
  status: ExpeditionStatus;
  isNaval: boolean;
  missionType: string;
};

export type MapIslandView = {
  id: string;
  name: string;
  size: number;
  centroid: { q: number; r: number };
};

export type MapPolisView = {
  id: string;
  name: string;
  isCapital: boolean;
  era?: EraNumber;
  q: number;
  r: number;
  userId: string;
  username: string;
  ownerUsername?: string;
  god: GodType;
  isOwn: boolean;
  newbieProtected?: boolean;
};

export type MapPoiView = {
  id: string;
  q: number;
  r: number;
  type: PoiType;
  nameKey: string;
  tier: number;
  power: number;
  rewardWood: number;
  rewardStone: number;
  rewardGrain: number;
  rewardGold: number;
  rewardAmbrosia: number;
  respawnsAt?: string | null;
};

export type TerritoryType = 'SACRED_SHRINE' | 'REALM_BASTION';

export type TerritoryBonusView = {
  faithProductionMul?: number;
  woodProductionMul?: number;
  stoneProductionMul?: number;
  grainProductionMul?: number;
  goldProductionMul?: number;
  expeditionAttackMul?: number;
  wallDefenseMul?: number;
  shrineDefenseBonus?: number;
  isHegemon?: boolean;
};

export type MapTerritoryView = {
  id: string;
  realm: RealmType;
  q: number;
  r: number;
  type: TerritoryType;
  nameKey: string;
  ownerUserId: string | null;
  ownerUsername: string | null;
  ownerAllianceId: string | null;
  ownerAllianceName: string | null;
  ownerAllianceTag: string | null;
  isHegemonBastion: boolean;
  bonus: TerritoryBonusView;
  garrisonCount: number;
  capturedAt: string | null;
};

export type TerritoryDetailView = {
  id: string;
  realm: RealmType;
  q: number;
  r: number;
  type: TerritoryType;
  nameKey: string;
  ownerUserId: string | null;
  ownerUsername: string | null;
  ownerAllianceId: string | null;
  ownerAllianceName: string | null;
  ownerAllianceTag: string | null;
  defensiveDoctrine: DoctrineId | null;
  canManageDoctrine: boolean;
  bonus: TerritoryBonusView;
  garrisonTotal: number;
  garrisonUnits: Record<string, number> | null;
  neutralGarrisonUnits: Record<string, number> | null;
  capturedAt: string | null;
};

export type MapHegemonView = {
  allianceId: string;
  name: string;
  tag: string;
};

export type MapApiResponse = {
  realm: RealmType;
  mapSeed: string;
  fleetSpeed: number;
  canColonize?: boolean;
  colonization?: ColonizationSummaryView;
  islands: MapIslandView[];
  polises: MapPolisView[];
  pois: MapPoiView[];
  territories?: MapTerritoryView[];
  hegemon?: MapHegemonView | null;
  titan?: WorldTitanView | null;
  expeditions: MapExpeditionView[];
};

export type CombatRoundView = {
  round: number;
  attackerAttack: number;
  defenderAttack: number;
  attackerUnitsRemaining: number;
  defenderUnitsRemaining: number;
  attackerLosses: number;
  defenderLosses: number;
  wallEffectiveBonus?: number;
};

export type CombatPhaseNavalView = {
  executed: boolean;
  rounds: CombatRoundView[];
  attackerSurvivors: Partial<Record<UnitId, number>>;
  defenderSurvivors: Partial<Record<UnitId, number>>;
  attackerLosses: Partial<Record<UnitId, number>>;
  defenderLosses: Partial<Record<UnitId, number>>;
  defenderDefenseLosses: Partial<Record<DefenseId, number>>;
  transportsSunk: boolean;
  landBattleSkipped: boolean;
};

export type CombatPhaseLandView = {
  executed: boolean;
  rounds: CombatRoundView[];
  attackerSurvivors: Partial<Record<UnitId, number>>;
  defenderSurvivors: Partial<Record<UnitId, number>>;
  attackerLosses: Partial<Record<UnitId, number>>;
  defenderLosses: Partial<Record<UnitId, number>>;
  defenderDefenseLosses: Partial<Record<DefenseId, number>>;
  rebuiltDefenses: Partial<Record<DefenseId, number>>;
  finalWallBonus: number;
};

export type CombatLootView = {
  wood: number;
  stone: number;
  grain: number;
  gold: number;
  relics: number;
  ambrosia: number;
  cargoCapacity: number;
  totalLooted: number;
};

export type CombatReportSummaryView = {
  winner?: 'attacker' | 'defender' | 'draw';
  terrain?: TerrainType;
  isNaval?: boolean;
  attackerDoctrine?: DoctrineId;
  defenderDoctrine?: DoctrineId;
  navalRounds?: number;
  landRounds?: number;
  transportsSunk?: boolean;
  landBattleSkipped?: boolean;
  attackerLosses?: Partial<Record<UnitId, number>>;
  defenderLosses?: Partial<Record<UnitId, number>>;
  attackerSurvivors?: Partial<Record<UnitId, number>>;
  defenderSurvivors?: Partial<Record<UnitId, number>>;
  rebuiltDefenses?: Partial<Record<DefenseId, number>>;
  loot?: Partial<CombatLootView>;
  glory?: number;
  navalPhase?: CombatPhaseNavalView;
  landPhase?: CombatPhaseLandView;
  ruinsOutcome?: {
    outcome?: 'treasure' | 'relic' | 'mercenaries' | 'clue' | 'ambush';
    winner?: 'attacker' | 'defender' | 'draw';
    rewards?: Partial<CombatLootView>;
    survivingUnits?: Partial<Record<UnitId, number>>;
    losses?: Partial<Record<UnitId, number>>;
  };
};

export type CombatReportView = {
  id: string;
  seed: string;
  attackerUserId: string;
  attackerPolisId: string | null;
  defenderUserId: string | null;
  defenderPolisId: string | null;
  targetRealm: RealmType;
  targetQ: number;
  targetR: number;
  targetType: string;
  targetNameKey: string | null;
  missionType: string;
  winner: 'attacker' | 'defender' | 'draw';
  attackerDoctrine: DoctrineId;
  defenderDoctrine: DoctrineId;
  terrain: TerrainType;
  isNaval: boolean;
  summary: CombatReportSummaryView;
  shareToken: string;
  embedTag: string;
  createdAt: string;
};

export type CombatSimulationResultView = {
  seed: string;
  winner: 'attacker' | 'defender' | 'draw';
  terrain: TerrainType;
  isNaval: boolean;
  attackerDoctrine: DoctrineId;
  defenderDoctrine: DoctrineId;
  navalPhase: CombatPhaseNavalView;
  landPhase: CombatPhaseLandView;
  attackerFinalUnits: Partial<Record<UnitId, number>>;
  defenderFinalUnits: Partial<Record<UnitId, number>>;
  attackerTotalLosses: Partial<Record<UnitId, number>>;
  defenderTotalLosses: Partial<Record<UnitId, number>>;
  defenderFinalDefenses: Partial<Record<DefenseId, number>>;
  rebuiltDefenses: Partial<Record<DefenseId, number>>;
  loot: CombatLootView;
  glory: number;
  isApproximate?: boolean;
  approximateWarning?: string;
};
