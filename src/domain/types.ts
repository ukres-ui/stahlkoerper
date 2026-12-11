/** Shared data model of the whole app (chapter 4). The domain layer owns these types. */

export type ID = string;
/** Local calendar day as YYYY-MM-DD. Fixed when an entry is created, never recalculated. */
export type DayKey = string;
/** 0 = Monday ... 6 = Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface Row {
  id: ID;
  createdAt: number;
  updatedAt: number;
  /** Reserved for a later sync feature (chapter 16). Rows are currently deleted for real. */
  deletedAt?: number;
}

export type Sex = 'm' | 'w' | 'x';
export type CalorieMode = 'maintain' | 'build' | 'cut';
export type Theme = 'dark' | 'light' | 'auto';
export type TrainingCredit = 'all' | 'half' | 'none';
export type WristPain = 'none' | 'mild' | 'joint';

export const EQUIPMENT = [
  'mat',
  'grips',
  'pullup_bar',
  'dip_bar',
  'dumbbells',
  'kettlebell',
  'bands',
  'bench',
  'chair',
  'table',
  'ab_wheel',
  'rope',
  'bike',
  'treadmill',
  'rower',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/** A dumbbell with one fixed weight. */
export interface FixedDumbbell {
  kg: number;
  /** Two of them. */
  pair: boolean;
}

export interface Plate {
  kg: number;
  count: number;
}

/** Adjustable dumbbell: the handle (or two equal ones) and the plates they share. */
export interface AdjustableDumbbell {
  handleKg: number;
  handles: 1 | 2;
  plates: Plate[];
}

export interface DumbbellInventory {
  fixed: FixedDumbbell[];
  sets: AdjustableDumbbell[];
}

/** What the person wants to build up; shapes the suggested week. */
export const FOCUS = ['sixpack', 'arms', 'back', 'legs', 'shoulders', 'chest'] as const;
export type FocusId = (typeof FOCUS)[number];

/** The quick answer after a workout. */
export type Feel = 'easy' | 'ok' | 'hard';

export interface Profile {
  id: 'me';
  createdAt: number;
  updatedAt: number;
  onboardedAt?: number;
  name: string;
  birthYear?: number;
  sex?: Sex;
  heightCm?: number;
  weightKg?: number;
  /** Self reported record from onboarding. 0 means unknown. Never unlocks badges. */
  startMaxPushups: number;
  goalPushups: 100;
  trainingDays: Weekday[];
  equipment: Equipment[];
  dumbbells?: DumbbellInventory;
  focus?: FocusId[];
  calorieMode: CalorieMode;
  kcalTargetOverride?: number;
  proteinPerKg: number;
  proteinTargetOverride?: number;
  trainingCredit: TrainingCredit;
  coreLevel?: 1 | 2 | 3;
  manualPhase?: 0 | 1 | 2 | 3 | 4;
  wristPain: WristPain;
  waterGoalMl: number;
  /** Daily goals follow body data and progress (domain/goals.ts). Unset means on. */
  autoGoals?: boolean;
  /** The water goal was set by hand and is left alone by the automatic goals. */
  waterManual?: boolean;
  foodEnabled: boolean;
  microSets: boolean;
  sound: boolean;
  /** What was bought with Funken and what is equipped. Purchases only ever get added, so devices can merge them. */
  shop?: ShopState;
  /** Audible despite the mute switch, at the price of pausing other music. */
  soundOverMute?: boolean;
  speech: boolean;
  /** 'tones' keeps the music of other apps running, 'key' speaks only important announcements, 'full' also counts aloud. */
  speechMode?: 'tones' | 'key' | 'full';
  voiceName?: string;
  speechRate?: number;
  /** Play the own recorded voice (clips) instead of the system voice. Unset: on as soon as one clip exists. */
  voicePack?: boolean;
  haptics: boolean;
  coach: boolean;
  theme: Theme;
  reducedMotion: boolean;
  mapTiles: boolean;
  /** Street map under routes is on unless this is set (the older opt-in `mapTiles` is no longer read). */
  mapOff?: boolean;
  offLookup: boolean;
  reminderTime: string;
  autoEndSet: boolean;
  depthAngle: number;
  upAngle: number;
  units: 'metric';
}

export type SetSource = 'camera' | 'tempo' | 'tap' | 'manual' | 'player';

export interface SetLog extends Row {
  sessionId?: ID;
  day: DayKey;
  at: number;
  exerciseId: string;
  reps?: number;
  seconds?: number;
  source: SetSource;
  tempoMs?: number;
  minElbowAngle?: number;
  bodyLineScore?: number;
  validReps?: number;
  invalidReps?: number;
  /** Mean camera quality 0..100. */
  quality?: number;
  rpe?: number;
  isRecordAttempt?: boolean;
  /** Milliseconds since set start for each repetition (ghost mode). */
  repTimes?: number[];
  /** Camera count before the user corrected it. */
  cameraCount?: number;
  /** Weight of each dumbbell used in this set. */
  weightKg?: number;
  /** 2 = one dumbbell in each hand. */
  dumbbells?: 1 | 2;
  /** Index inside the planned session, if any. */
  planIndex?: number;
}

export type PushKind = 'volume' | 'intensity' | 'ladder' | 'test';

export interface SessionPlanSnapshot {
  kind: PushKind;
  phase: number;
  targets: number[];
  restSec: number;
  /** Rest after each set, when it differs from restSec (cluster sets). */
  rests?: number[];
  variant: string;
  deload: boolean;
  amrapLast: boolean;
}

export interface WorkoutSession extends Row {
  day: DayKey;
  startedAt: number;
  endedAt: number;
  templateId: string;
  title: string;
  activeSeconds: number;
  kcal: number;
  rpe?: number;
  feel?: Feel;
  note?: string;
  /** True when every planned step was finished. */
  completed: boolean;
  plan?: SessionPlanSnapshot;
}

export type CardioKind = 'run' | 'walk' | 'bike' | 'rope' | 'swim' | 'other' | 'interval';

export interface CardioLog extends Row {
  day: DayKey;
  startedAt: number;
  endedAt: number;
  kind: CardioKind;
  title?: string;
  distanceM?: number;
  movingSeconds: number;
  kcal: number;
  routeId?: ID;
  avgHr?: number;
  rpe?: number;
  elevationGainM?: number;
  bestKmSec?: number;
  source: 'gps' | 'manual' | 'timer' | 'import';
  program?: { id: 'learn-run'; week: number; session: number };
}

export interface RoutePoint {
  t: number;
  lat: number;
  lon: number;
  acc: number;
  alt?: number;
  /** Marks a recording gap before this point (more than 15 s without signal). */
  gap?: boolean;
}

export interface Route extends Row {
  points: RoutePoint[];
  simplified: [number, number][];
  splitsSec: number[];
  laps: number[];
}

export interface Per100 {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  sugar?: number;
  fiber?: number;
  salt?: number;
}

export type FoodSource = 'builtin' | 'off' | 'custom';

export interface FoodItem extends Row {
  name: string;
  brand?: string;
  barcode?: string;
  per100: Per100;
  servingG?: number;
  /** Whole package, in g or ml like all amounts of this food. */
  packageG?: number;
  /** Drinks are measured in millilitres; values then apply per 100 ml. Default g. */
  unit?: 'g' | 'ml';
  /** Plain water: counted in the water log instead of a meal. */
  water?: boolean;
  source: FoodSource;
  favorite?: boolean;
  category?: string;
  imageUrl?: string;
  /** Energy does not match macros (more than 25 percent off). */
  implausible?: boolean;
}

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: readonly Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface FoodEntry extends Row {
  day: DayKey;
  at: number;
  foodId: ID;
  grams: number;
  meal: Meal;
  snapshot: Per100;
  name: string;
}

export interface MealTemplate extends Row {
  name: string;
  items: { foodId: ID; name: string; grams: number; snapshot: Per100 }[];
}

export interface BodyMetric extends Row {
  day: DayKey;
  weightKg?: number;
  waistCm?: number;
  note?: string;
}

export interface WaterLog extends Row {
  day: DayKey;
  ml: number;
}

export interface Checkin extends Row {
  day: DayKey;
  kind: 'rest' | 'mobility';
}

export interface BadgeUnlock extends Row {
  badgeId: string;
  at: number;
}

export interface IntervalPreset extends Row {
  name: string;
  warmupSec: number;
  workSec: number;
  restSec: number;
  rounds: number;
  cooldownSec: number;
}

export type DayPlanType = 'push' | 'core' | 'body' | 'hiit' | 'run' | 'mobility' | 'rest';

export interface Vacation {
  from: DayKey;
  to: DayKey;
}

export interface PlanState {
  id: 'plan';
  updatedAt: number;
  programStart: DayKey;
  /** Manual day moves, keyed by calendar day. */
  overrides: Record<DayKey, DayPlanType>;
  vacations: Vacation[];
  runWeek: number;
  runSessionsDone: number;
  /** Which training days were planned from which day on (keeps old streaks stable). */
  trainingDaysHistory: { from: DayKey; days: Weekday[] }[];
}

export interface UsageFlags {
  usedScanner?: boolean;
  usedGps?: boolean;
  usedBackup?: boolean;
}

/** Everything derived values are computed from. */
export interface AppData {
  profile: Profile;
  plan: PlanState;
  sets: SetLog[];
  sessions: WorkoutSession[];
  cardio: CardioLog[];
  food: FoodEntry[];
  body: BodyMetric[];
  water: WaterLog[];
  checkins: Checkin[];
  flags: UsageFlags;
  /** Funken from the arena (duels, ranks, campaign, league). Computed in data/arena.ts, never stored. */
  bonusFunken?: number;
}

export type ShopSlot = 'accent' | 'flame' | 'confetti' | 'title' | 'sound';

/** One purchase. The balance is always computed: earned Funken minus the prices of all entries. */
export interface ShopEntry {
  id: string;
  day: DayKey;
  at: number;
}

export interface ShopState {
  log: ShopEntry[];
  equipped: Partial<Record<ShopSlot, string>>;
}
