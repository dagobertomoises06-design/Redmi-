export type CarSystemCategory = 'engine' | 'chassis' | 'body';

export type PartId =
  | 'block'
  | 'head'
  | 'fuel'
  | 'ignition'
  | 'radiator'
  | 'suspension'
  | 'brakes'
  | 'exhaust'
  | 'transmission'
  | 'tires'
  | 'bodywork'
  | 'bumpers';

export type PartTier = 'stock' | 'sport' | 'race';

export interface PartState {
  id: PartId;
  condition: number; // 0 to 100
  tier: PartTier;
  diagnosed: boolean;
  installed?: boolean; // undefined/true = installed, false = stripped/missing
}

export interface PartDefinition {
  id: PartId;
  name: string;
  category: CarSystemCategory;
  shortDesc: string;
  baseReplaceCost: number;
  sportCost: number;
  raceCost: number;
  powerGainSport: number; // % bonus
  powerGainRace: number;
  handlingGainSport: number;
  handlingGainRace: number;
  brakeGainSport: number;
  brakeGainRace: number;
  weightDeltaSport: number; // kg
  weightDeltaRace: number;
  hitZone: 'engine' | 'front' | 'rear' | 'roof' | 'wheels' | 'underbody';
}

export type EngineSwapId =
  | 'original'
  | 'i4_20'
  | 'i6_41'
  | 'i6_30t'
  | 'boxer_32'
  | 'v8_57';

export interface EngineSwapOption {
  id: EngineSwapId;
  name: string;
  cylinders: number;
  soundType: 'i4' | 'v4' | 'i6' | 'v8' | 'boxer';
  displacement: string;
  baseHp: number;
  baseTorque: number; // kgfm
  redline: number;
  peakRpm: number;
  weightDelta: number;
  cost: number;
  description: string;
}

export type AspirationId = 'na' | 'itb' | 'turbo' | 'supercharger';

export interface AspirationOption {
  id: AspirationId;
  name: string;
  cost: number;
  hpMultiplier: number;
  torqueMultiplier: number;
  description: string;
}

export interface TuningSettings {
  engineSwap: EngineSwapId;
  aspiration: AspirationId;
  turboBoost: number; // 0.0 to 2.0 bar
  gearRatio: number; // 0.7 (curta) to 1.3 (longa)
  suspensionHeight: number; // -60 (rebaixado) to +40 (rali) mm
  camber: number; // -10 to 0 deg
  springStiffness: number; // 1 to 10
  brakeBias: number; // 35 to 75 (% dianteiro)
  ecuMap: number; // 0 (econômico) to 100 (agressivo)
  tirePressure: number; // 18 to 40 psi
}

export type PaintFinish =
  | 'solid'
  | 'metallic'
  | 'pearl'
  | 'matte'
  | 'chrome'
  | 'patina';

export type LiveryId =
  | 'none'
  | 'stripes'
  | 'side_stripe'
  | 'race_number'
  | 'rally'
  | 'two_tone';

export type BumperStyle = 'stock' | 'sport_splitter' | 'race_delete';
export type SpoilerStyle = 'none' | 'ducktail' | 'gt_low' | 'gt_high';
export type HoodStyle = 'stock' | 'scoop' | 'blower_cut';
export type ExhaustStyle = 'single' | 'dual_chrome' | 'side_pipe';
export type RimStyle = 'hubcap' | 'bbs_mesh' | 'five_spoke' | 'deep_dish' | 'rally_steel';
export type HeadlightTint = 'warm' | 'white' | 'xenon';

export interface VisualConfig {
  paintColor: string;
  secondaryColor: string;
  paintFinish: PaintFinish;
  livery: LiveryId;
  raceNumber: number;
  bumperFront: BumperStyle;
  spoiler: SpoilerStyle;
  widebody: boolean;
  sideSkirts: boolean;
  hoodStyle: HoodStyle;
  exhaustStyle: ExhaustStyle;
  rimStyle: RimStyle;
  rimColor: string;
  caliperColor: string;
  windowTint: number; // 0 to 0.85
  headlightTint: HeadlightTint;
  headlightsOn: boolean;
  licensePlate: string;
}

export type SilhouetteType =
  | 'sedan_box'
  | 'sedan_exec'
  | 'coupe_rear'
  | 'rally_sedan'
  | 'muscle_coupe'
  | 'beetle'
  | 'fastback'
  | 'sports_euro';

export interface CarGeometrySpec {
  silhouette: SilhouetteType;
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  track: number;
  wheelRadius: number;
  wheelWidth: number;
  groundClearance: number;
  cabinStart: number; // -1..1 relative to length
  cabinEnd: number;
  cabinHeight: number;
  headlightStyle: 'round_single' | 'round_dual' | 'square' | 'wide_oval';
  grilleStyle: 'wide_bars' | 'vertical' | 'split' | 'mesh' | 'none_front';
  rearEngine: boolean;
}

export interface CarBlueprint {
  id: string;
  brand: string;
  model: string;
  year: number;
  origin: string;
  era: string;
  category: 'Clássico' | 'Executivo' | 'Rali' | 'Muscle' | 'Esportivo';
  description: string;
  basePrice: number;
  baseWeight: number; // kg
  baseHp: number;
  baseTorque: number; // kgfm
  redline: number;
  peakRpm: number;
  soundType: 'i4' | 'v4' | 'i6' | 'v8' | 'boxer';
  cylinders: number;
  displacement: string;
  drivetrain: 'RWD' | 'FWD' | 'AWD';
  defaultColor: string;
  secondaryColor: string;
  geometry: CarGeometrySpec;
}

export interface OwnedCar {
  uid: string;
  blueprintId: string;
  nickname?: string;
  mileageKm: number;
  purchasePrice: number;
  parts: Record<PartId, PartState>;
  tuning: TuningSettings;
  visual: VisualConfig;
  bestDragEt?: number;
  bestCircuitTime?: number;
  bestDriftScore?: number;
  bestRallyTime?: number;
  isChallengeCar?: boolean;
  challengeId?: string;
  isProjectFromScratch?: boolean;
  projectCompleted?: boolean;
}

export type InspectionMode = 'showroom' | 'engine' | 'lift' | 'exploded';

export type LightingPreset = 'workshop' | 'golden' | 'night';

export type TrackMode = 'drag' | 'circuit' | 'drift' | 'rally';

export type ActiveScreen =
  | 'garage'
  | 'market'
  | 'challenges'
  | 'tracks'
  | 'racing'
  | 'openworld'
  | 'projects';

export interface DockTab {
  id: 'reparo' | 'tunagem' | 'visual' | 'dino' | 'garagem';
}

export interface ChallengeGoal {
  type: 'min_condition' | 'min_system_condition' | 'min_hp' | 'aspiration' | 'engine_swap' | 'max_suspension' | 'min_suspension' | 'min_camber' | 'spoiler' | 'widebody' | 'paint_finish' | 'part_tier';
  system?: CarSystemCategory;
  partId?: PartId;
  tier?: PartTier;
  value?: number | string | boolean;
  label: string;
}

export interface MechanicChallenge {
  id: string;
  title: string;
  client: string;
  difficulty: 'Fácil' | 'Médio' | 'Difícil' | 'Mestre';
  blueprintId: string;
  symptom: string;
  budget: number;
  rewardCash: number;
  rewardXp: number;
  timeLimitSec?: number;
  initialPartOverrides: Partial<Record<PartId, number>>;
  initialPaint?: string;
  initialFinish?: PaintFinish;
  goals: ChallengeGoal[];
}

export interface ComputedCarStats {
  hp: number;
  baseHp: number;
  torque: number; // kgfm
  baseTorque: number;
  weight: number; // kg
  redline: number;
  peakRpm: number;
  zeroToHundred: number; // seconds
  quarterMileEt: number; // seconds
  quarterMileTrap: number; // km/h
  topSpeed: number; // km/h
  handling: number; // 0..100
  braking: number; // 0..100
  driftRating: number; // 0..100
  rallyRating: number; // 0..100
  overallCondition: number; // 0..100
  engineCondition: number;
  chassisCondition: number;
  bodyCondition: number;
  marketValue: number;
  soundType: 'i4' | 'v4' | 'i6' | 'v8' | 'boxer';
  boostBar: number;
  drivable: boolean;
  dynoCurve: Array<{ rpm: number; hp: number; torque: number; baseHp: number; baseTorque: number }>;
}

export interface MarketListing {
  uid: string;
  blueprintId: string;
  price: number;
  mileageKm: number;
  conditionAvg: number;
  paintColor: string;
  paintFinish: PaintFinish;
  parts: Record<PartId, PartState>;
  note: string;
}

export interface RaceResult {
  mode: TrackMode;
  won: boolean;
  medal: 'Ouro' | 'Prata' | 'Bronze' | 'Concluído';
  primaryLabel: string;
  primaryValue: string;
  secondaryLabel: string;
  secondaryValue: string;
  rewardCash: number;
  rewardXp: number;
  isNewRecord: boolean;
}

export interface GameState {
  cash: number;
  xp: number;
  level: number;
  ownedCars: OwnedCar[];
  activeCarUid: string;
  completedChallenges: string[];
  discoveredBarnFinds: string[];
  bestRecords: {
    dragEt: number | null;
    circuitTime: number | null;
    driftScore: number | null;
    rallyTime: number | null;
    openWorldTopSpeed: number | null;
    openWorldZeroHundred: number | null;
  };
  marketListings: MarketListing[];
}

export interface BarnFindSpot {
  id: string;
  name: string;
  blueprintId: string;
  x: number;
  z: number;
  hint: string;
  towFee: number;
  color: string;
}
