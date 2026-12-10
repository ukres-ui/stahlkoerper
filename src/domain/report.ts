/**
 * Week, month and year reports. Everything is rebuilt from the raw entries of the merged data
 * (AppData), so it works the same on every device of an account. Nothing is stored and nothing is guessed:
 * a value without data is null, never NaN and never an invented number.
 */
import type { AppData, DayKey, UsageFlags } from './types';
import { addDays, diffDays, weekStart } from './dates';
import { computeDerived, type Derived } from './derived';
import { analyzePushups, computeStats, countedReps, type RecordEvent, type Stats } from './stats';
import { computeStreak, isPlannedDay } from './streak';
import { boughtShieldsByDay } from './shop';
import { ALL_PUSHUPS } from './exercises';
import { BADGES, badgeById, badgeXp, isUnlocked, type MetricValues } from './badges';
import { goalDays } from './goals';
import { levelOf } from './level';
import { indexByDay, type DayIndex } from './quests';
import { highlightTexts, rep } from '../i18n/report.de';

export type PeriodKind = 'week' | 'month' | 'year';

/** What a caller passes in: any day of the period may serve as `start`, it is normalised. */
export interface PeriodRef {
  kind: PeriodKind;
  start: DayKey;
}

export interface Period extends PeriodRef {
  end: DayKey;
}

/** Thresholds of the rule based sentences, in one place so they can be checked. */
export const REPORT_RULES = {
  /** An "improvement" needs at least this many percent and a real earlier value. */
  improvePct: 10,
  streakMin: 5,
  questsMin: 5,
  weightMinKg: 0.5,
  loggingMinDays: 5,
  loggingMinShare: 0.7,
  consistencyMinPlanned: 2,
  consistencyMostShare: 0.75,
  consistencyMostMinPlanned: 3,
  hintMinDays: 3,
  proteinGap: 0.85,
  waterGap: 0.7,
  restDaysInWeek: 6,
  enduranceMinTrainingDays: 3,
  maxHighlights: 4,
  /** Pace limits in seconds per kilometre; outside them a value is a recording error. */
  paceMinSec: 150,
  paceMaxSec: 1200,
} as const;

const pad = (n: number, size = 2) => String(n).padStart(size, '0');

function ymd(key: DayKey): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

const monthStart = (y: number, m: number): DayKey => `${pad(y, 4)}-${pad(m)}-01`;

/** The real bounds of the week (Monday to Sunday), month or year that contains `anyDay`. */
export function periodOf(kind: PeriodKind, anyDay: DayKey): Period {
  if (kind === 'week') {
    const start = weekStart(anyDay);
    return { kind, start, end: addDays(start, 6) };
  }
  const [y, m] = ymd(anyDay);
  if (kind === 'month') {
    const next = m === 12 ? monthStart(y + 1, 1) : monthStart(y, m + 1);
    return { kind, start: monthStart(y, m), end: addDays(next, -1) };
  }
  return { kind, start: `${pad(y, 4)}-01-01`, end: `${pad(y, 4)}-12-31` };
}

/** The period `n` steps away (negative: earlier). Works across month and year boundaries. */
export function shiftPeriod(ref: PeriodRef, n: number): Period {
  const base = periodOf(ref.kind, ref.start);
  if (ref.kind === 'week') return periodOf('week', addDays(base.start, 7 * n));
  const [y, m] = ymd(base.start);
  if (ref.kind === 'year') return periodOf('year', monthStart(y + n, 1));
  const index = y * 12 + (m - 1) + n;
  return periodOf('month', monthStart(Math.floor(index / 12), (((index % 12) + 12) % 12) + 1));
}

export const periodDays = (p: Pick<Period, 'start' | 'end'>) => diffDays(p.start, p.end) + 1;

/** ISO week number (week 1 holds the first Thursday), weeks start on Monday. */
export function isoWeekOf(day: DayKey): { week: number; year: number } {
  const thursday = addDays(weekStart(day), 3);
  const [year] = ymd(thursday);
  return { week: Math.floor(diffDays(`${pad(year, 4)}-01-01`, thursday) / 7) + 1, year };
}

export interface Compare {
  value: number | null;
  previous: number | null;
  /** value - previous, null when the earlier period has nothing to compare with. */
  delta: number | null;
  /** Change in percent, null when there is no earlier value above zero. */
  pct: number | null;
}

export type CompareKey =
  'pushups' | 'sessions' | 'activeDays' | 'minutes' | 'kcal' | 'km' | 'xp' | 'avgKcal' | 'avgProtein' | 'avgWater';

export interface SeriesPoint {
  start: DayKey;
  end: DayKey;
  /** The bucket lies after today. */
  future: boolean;
  /** Some real training happened in it. */
  active: boolean;
  pushups: number;
  seconds: number;
  km: number;
  xp: number;
}

export type HighlightId =
  | 'record'
  | 'improve'
  | 'consistency'
  | 'streak'
  | 'level'
  | 'badges'
  | 'quests'
  | 'weight'
  | 'logging'
  | 'bestDay'
  | 'summary'
  | 'hintProtein'
  | 'hintWater'
  | 'hintEndurance'
  | 'hintRest';

export interface Highlight {
  id: HighlightId;
  tone: 'good' | 'info' | 'hint';
  text: string;
}

export type ReportStatus = 'future' | 'beforeData' | 'empty' | 'ok';

export interface Report {
  kind: PeriodKind;
  start: DayKey;
  end: DayKey;
  days: number;
  /** Days of the period up to and including today (0 for a future period). */
  elapsed: number;
  /** The period contains today and is not finished ("bisher"). */
  isCurrent: boolean;
  status: ReportStatus;
  label: { year: number; month: number; isoWeek: number; isoYear: number };
  firstDay?: DayKey;
  previous: {
    start: DayKey;
    end: DayKey;
    /** Last day that is compared. Before `end` while the current period is unfinished. */
    compareEnd: DayKey;
    partial: boolean;
    hasData: boolean;
  };
  hero: { metric: 'pushups' | 'minutes' | 'xp'; value: number };
  training: {
    sessions: number;
    sets: number;
    activeDays: number;
    /** Planned training days that are over (today only when it is already done). */
    plannedDays: number;
    plannedDone: number;
    plannedTotal: number;
    checkins: number;
    activeSeconds: number;
    activeMinutes: number;
    kcal: number;
    pushups: number;
    bestSet: number;
    records: RecordEvent[];
    newRecord?: { reps: number; previous: number; day: DayKey };
    rpeAvg: number | null;
    camera: { valid: number; invalid: number; share: number | null };
  };
  endurance: {
    sessions: number;
    km: number;
    seconds: number;
    minutes: number;
    runs: number;
    walks: number;
    rides: number;
    other: number;
    bestPace?: { secPerKm: number; basis: 'km' | 'run' };
  };
  /** Only when food tracking is switched on. */
  food?: {
    days: number;
    avgKcal: number | null;
    kcalTarget: number | null;
    avgProtein: number | null;
    proteinTarget: number;
  };
  /** `goalMl` is the latest goal of the period; `goalVaries` when other days of it had a different one. */
  water: { days: number; avgMl: number | null; goalMl: number; goalVaries: boolean; daysAtGoal: number };
  body: {
    weighIns: number;
    first: { day: DayKey; kg: number } | null;
    last: { day: DayKey; kg: number } | null;
    /** last - first, null with fewer than two weigh-in days. */
    delta: number | null;
  };
  progress: {
    xp: number;
    levelStart: number;
    levelEnd: number;
    levelsGained: number;
    longestStreak: number;
    currentStreak: number;
    badges: string[];
    quests: number;
    challenges: number;
  };
  bestDay?: { day: DayKey; xp: number; pushups: number; seconds: number };
  /** One point per day (week, month) or per month (year). */
  series: SeriesPoint[];
  compare: Record<CompareKey, Compare>;
  highlights: Highlight[];
}

// ---------------------------------------------------------------------------------------------------------------
// Context: everything that does not depend on the chosen period, computed once per data state.

interface XpDay {
  xp: number;
  quests: number;
  challenges: number;
}

export interface ReportContext {
  today: DayKey;
  derived: Derived;
  index: DayIndex;
  records: RecordEvent[];
  streakByDay: Map<DayKey, number>;
  xpByDay: Map<DayKey, XpDay>;
  /** XP entries without badges. Badge XP is added by looking at when each badge became reachable. */
  plainXp: { day: DayKey; amount: number }[];
  firstDay?: DayKey;
  days: Map<DayKey, DayAgg>;
  badgeSets: Map<DayKey, ReadonlySet<string>>;
  data: AppData;
}

/** Prepares what all periods share. Pass the app's `derived` to save a second computation. */
export function prepareReport(data: AppData, today: DayKey, derived?: Derived): ReportContext {
  const d = derived && derived.today === today ? derived : computeDerived(data, [], today);
  const xpByDay = new Map<DayKey, XpDay>();
  const plainXp: { day: DayKey; amount: number }[] = [];
  for (const e of d.xp.entries) {
    if (e.reason === 'badge') continue;
    plainXp.push({ day: e.day, amount: e.amount });
    const slot = xpByDay.get(e.day) ?? { xp: 0, quests: 0, challenges: 0 };
    slot.xp += e.amount;
    if (e.reason === 'quest') slot.quests++;
    if (e.reason === 'challenge') slot.challenges++;
    xpByDay.set(e.day, slot);
  }
  const streakByDay = new Map<DayKey, number>();
  computeStreak({
    activeDays: d.stats.activeDays,
    trainingDays: d.stats.trainingDays,
    plan: data.plan,
    today,
    boughtShields: boughtShieldsByDay(data.profile.shop?.log ?? []),
    onDay: (day, current) => streakByDay.set(day, current),
  });
  const index = indexByDay(data);
  let firstDay: DayKey | undefined;
  for (const day of index.keys()) if (!firstDay || day < firstDay) firstDay = day;
  return {
    today,
    derived: d,
    index,
    records: analyzePushups(data.sets).records,
    streakByDay,
    xpByDay,
    plainXp,
    firstDay,
    days: new Map(),
    badgeSets: new Map(),
    data,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Per day numbers, summed up for any range.

interface DayAgg {
  any: boolean;
  trained: boolean;
  sets: number;
  pushups: number;
  bestSet: number;
  camValid: number;
  camInvalid: number;
  setRpeSum: number;
  setRpeN: number;
  sessions: number;
  sessionSec: number;
  kcal: number;
  rpeSum: number;
  rpeN: number;
  cardio: number;
  cardioSec: number;
  meters: number;
  runs: number;
  walks: number;
  rides: number;
  others: number;
  bestKmSec: number;
  bestRunSecPerKm: number;
  checkins: number;
  foodEntries: number;
  foodKcal: number;
  foodProtein: number;
  waterMl: number;
  waterEntries: number;
  xp: number;
  quests: number;
  challenges: number;
}

const emptyAgg = (): DayAgg => ({
  any: false,
  trained: false,
  sets: 0,
  pushups: 0,
  bestSet: 0,
  camValid: 0,
  camInvalid: 0,
  setRpeSum: 0,
  setRpeN: 0,
  sessions: 0,
  sessionSec: 0,
  kcal: 0,
  rpeSum: 0,
  rpeN: 0,
  cardio: 0,
  cardioSec: 0,
  meters: 0,
  runs: 0,
  walks: 0,
  rides: 0,
  others: 0,
  bestKmSec: 0,
  bestRunSecPerKm: 0,
  checkins: 0,
  foodEntries: 0,
  foodKcal: 0,
  foodProtein: 0,
  waterMl: 0,
  waterEntries: 0,
  xp: 0,
  quests: 0,
  challenges: 0,
});

/** A pace outside these bounds is a recording error, not a result. */
const sensiblePace = (secPerKm: number) => secPerKm >= REPORT_RULES.paceMinSec && secPerKm <= REPORT_RULES.paceMaxSec;

const finite = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

function dayAgg(ctx: ReportContext, day: DayKey): DayAgg {
  const cached = ctx.days.get(day);
  if (cached) return cached;
  const a = emptyAgg();
  const bucket = ctx.index.get(day);
  if (bucket) {
    const implausible = ctx.derived.stats.implausibleSets;
    a.any = true;
    for (const s of bucket.sets) {
      const reps = finite(s.reps);
      if (reps > 0 || finite(s.seconds) > 0) {
        a.trained = true;
        a.sets++;
      }
      if (typeof s.rpe === 'number') {
        a.setRpeSum += s.rpe;
        a.setRpeN++;
      }
      if (ALL_PUSHUPS.has(s.exerciseId) && reps > 0 && !implausible.has(s.id)) {
        const counted = countedReps(s);
        a.pushups += counted;
        a.bestSet = Math.max(a.bestSet, counted);
        if (s.source === 'camera' && typeof s.validReps === 'number') {
          a.camValid += s.validReps;
          a.camInvalid += finite(s.invalidReps);
        }
      }
    }
    for (const w of bucket.sessions) {
      a.trained = true;
      a.sessions++;
      a.sessionSec += finite(w.activeSeconds);
      a.kcal += finite(w.kcal);
      if (typeof w.rpe === 'number') {
        a.rpeSum += w.rpe;
        a.rpeN++;
      }
    }
    for (const c of bucket.cardio) {
      a.trained = true;
      a.cardio++;
      a.cardioSec += finite(c.movingSeconds);
      a.meters += finite(c.distanceM);
      a.kcal += finite(c.kcal);
      if (c.kind === 'run') a.runs++;
      else if (c.kind === 'walk') a.walks++;
      else if (c.kind === 'bike') a.rides++;
      else a.others++;
      if (typeof c.rpe === 'number') {
        a.rpeSum += c.rpe;
        a.rpeN++;
      }
      if (c.kind === 'run') {
        if (c.bestKmSec && sensiblePace(c.bestKmSec) && (!a.bestKmSec || c.bestKmSec < a.bestKmSec))
          a.bestKmSec = c.bestKmSec;
        if (finite(c.distanceM) >= 1000 && finite(c.movingSeconds) >= 60) {
          const pace = c.movingSeconds / (c.distanceM! / 1000);
          if (sensiblePace(pace) && (!a.bestRunSecPerKm || pace < a.bestRunSecPerKm)) a.bestRunSecPerKm = pace;
        }
      }
    }
    a.checkins = bucket.checkins.length;
    for (const f of bucket.food) {
      a.foodEntries++;
      a.foodKcal += (finite(f.snapshot.kcal) * finite(f.grams)) / 100;
      a.foodProtein += (finite(f.snapshot.protein) * finite(f.grams)) / 100;
    }
    for (const w of bucket.water) {
      a.waterEntries++;
      a.waterMl += finite(w.ml);
    }
  }
  const xp = ctx.xpByDay.get(day);
  if (xp) {
    a.xp = xp.xp;
    a.quests = xp.quests;
    a.challenges = xp.challenges;
    a.any = true;
  }
  ctx.days.set(day, a);
  return a;
}

interface Totals extends Omit<
  DayAgg,
  'trained' | 'foodEntries' | 'waterEntries' | 'waterMl' | 'foodKcal' | 'foodProtein' | 'bestKmSec' | 'bestRunSecPerKm'
> {
  trainedDays: number;
  foodDays: number;
  foodKcal: number;
  foodProtein: number;
  waterDays: number;
  waterMl: number;
  waterGoalDays: number;
  bestKmSec: number;
  bestRunSecPerKm: number;
}

const NUMERIC_SUMS = [
  'sets',
  'pushups',
  'camValid',
  'camInvalid',
  'setRpeSum',
  'setRpeN',
  'sessions',
  'sessionSec',
  'kcal',
  'rpeSum',
  'rpeN',
  'cardio',
  'cardioSec',
  'meters',
  'runs',
  'walks',
  'rides',
  'others',
  'checkins',
  'xp',
  'quests',
  'challenges',
] as const;

/** Sums all days from `from` to `to`. An empty or reversed range gives zeros. */
function aggregate(ctx: ReportContext, from: DayKey, to: DayKey): Totals {
  const t: Totals = {
    any: false,
    sets: 0,
    pushups: 0,
    bestSet: 0,
    camValid: 0,
    camInvalid: 0,
    setRpeSum: 0,
    setRpeN: 0,
    sessions: 0,
    sessionSec: 0,
    kcal: 0,
    rpeSum: 0,
    rpeN: 0,
    cardio: 0,
    cardioSec: 0,
    meters: 0,
    runs: 0,
    walks: 0,
    rides: 0,
    others: 0,
    checkins: 0,
    xp: 0,
    quests: 0,
    challenges: 0,
    trainedDays: 0,
    foodDays: 0,
    foodKcal: 0,
    foodProtein: 0,
    waterDays: 0,
    waterMl: 0,
    waterGoalDays: 0,
    bestKmSec: 0,
    bestRunSecPerKm: 0,
  };
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const a = dayAgg(ctx, day);
    if (!a.any) continue;
    t.any = true;
    for (const key of NUMERIC_SUMS) t[key] += a[key];
    t.bestSet = Math.max(t.bestSet, a.bestSet);
    if (a.trained) t.trainedDays++;
    if (a.foodEntries > 0) {
      t.foodDays++;
      t.foodKcal += a.foodKcal;
      t.foodProtein += a.foodProtein;
    }
    if (a.waterEntries > 0) {
      t.waterDays++;
      t.waterMl += a.waterMl;
      // Judged by the goal that applied on that day, like the rings on the home screen.
      const goal = ctx.derived.goalsOn(day).waterMl;
      if (goal > 0 && a.waterMl >= goal) t.waterGoalDays++;
    }
    if (a.bestKmSec && (!t.bestKmSec || a.bestKmSec < t.bestKmSec)) t.bestKmSec = a.bestKmSec;
    if (a.bestRunSecPerKm && (!t.bestRunSecPerKm || a.bestRunSecPerKm < t.bestRunSecPerKm))
      t.bestRunSecPerKm = a.bestRunSecPerKm;
  }
  return t;
}

const minOf = (a: DayKey, b: DayKey) => (a < b ? a : b);

// ---------------------------------------------------------------------------------------------------------------
// Badges and levels: replayed from the raw entries, so they do not depend on when a device noticed them.

function metricValues(stats: Stats, longestStreak: number, flags: UsageFlags): MetricValues {
  return {
    record: stats.record,
    dayPushups: stats.maxDayPushups,
    totalPushups: stats.totalPushups,
    longestStreak,
    workouts: stats.workouts,
    coreWorkouts: stats.coreWorkouts,
    plankSec: stats.longestPlankSec,
    cardioKm: stats.cardioKm,
    longestRunKm: stats.longestRunKm,
    cardioMinutes: stats.cardioMinutes,
    foodDays: stats.foodDays,
    proteinDays: stats.proteinGoalDays,
    waterDays: stats.waterGoalDays,
    weeks3: stats.weeksWithThree,
    qualitySets: stats.qualitySets,
    cameraReps: stats.cameraValidReps,
    variants: stats.variants,
    earlySessions: stats.earlySessions,
    restCheckins: stats.restCheckins,
    usedScanner: flags.usedScanner ? 1 : 0,
    usedGps: flags.usedGps ? 1 : 0,
    usedBackup: flags.usedBackup ? 1 : 0,
  };
}

const EMPTY_SET: ReadonlySet<string> = new Set();

/** Badges that are reached when only the entries up to `cutoff` exist. */
function fulfilledAsOf(ctx: ReportContext, cutoff: DayKey): ReadonlySet<string> {
  if (!ctx.firstDay || cutoff < ctx.firstDay) return EMPTY_SET;
  if (cutoff >= ctx.today) return ctx.derived.fulfilled;
  const cached = ctx.badgeSets.get(cutoff);
  if (cached) return cached;
  const data = ctx.data;
  const upTo = <T extends { day: DayKey }>(rows: T[]) => rows.filter((r) => r.day <= cutoff);
  const sub: AppData = {
    ...data,
    sets: upTo(data.sets),
    sessions: upTo(data.sessions),
    cardio: upTo(data.cardio),
    food: upTo(data.food),
    body: upTo(data.body),
    water: upTo(data.water),
    checkins: upTo(data.checkins),
  };
  const stats = computeStats(sub);
  // Protein and water badges count against the goal of each day, as in derived.ts.
  const reached = goalDays(indexByDay(sub), { on: ctx.derived.goalsOn }, stats.implausibleSets);
  stats.proteinGoalDays = reached.protein;
  stats.waterGoalDays = reached.water;
  const streak = computeStreak({
    activeDays: stats.activeDays,
    trainingDays: stats.trainingDays,
    plan: data.plan,
    today: cutoff,
    boughtShields: boughtShieldsByDay(data.profile.shop?.log ?? []),
  });
  const values = metricValues(stats, streak.longest, data.flags);
  const set = new Set(BADGES.filter((b) => isUnlocked(b, values)).map((b) => b.id));
  ctx.badgeSets.set(cutoff, set);
  return set;
}

const badgeXpSum = (ids: Iterable<string>) => {
  let sum = 0;
  for (const id of ids) {
    const def = badgeById(id);
    if (def) sum += badgeXp(def.tier);
  }
  return sum;
};

// ---------------------------------------------------------------------------------------------------------------

function makeCompare(value: number | null, previous: number | null, comparable: boolean): Compare {
  const ok = comparable && value !== null && previous !== null && Number.isFinite(value) && Number.isFinite(previous);
  if (!ok) return { value, previous: comparable ? previous : null, delta: null, pct: null };
  const delta = value - previous;
  return { value, previous, delta, pct: previous > 0 ? (delta / previous) * 100 : null };
}

const mean = (sum: number, n: number) => (n > 0 ? sum / n : null);

/** Planned training days in [from, to]; `elapsed` ones only up to yesterday (today counts once it is done). */
function plannedDays(ctx: ReportContext, from: DayKey, to: DayKey) {
  const plan = ctx.data.plan;
  const lo = from > plan.programStart ? from : plan.programStart;
  const trained = ctx.derived.stats.trainingDays;
  let total = 0;
  for (let day = lo; day <= to; day = addDays(day, 1)) if (isPlannedDay(plan, day)) total++;
  let upto = minOf(to, ctx.today);
  if (upto === ctx.today && !trained.has(ctx.today)) upto = addDays(ctx.today, -1);
  let elapsed = 0;
  let done = 0;
  for (let day = lo; day <= upto; day = addDays(day, 1)) {
    if (!isPlannedDay(plan, day)) continue;
    elapsed++;
    if (trained.has(day)) done++;
  }
  return { total, elapsed, done };
}

function buildSeries(ctx: ReportContext, period: Period): SeriesPoint[] {
  const point = (start: DayKey, end: DayKey): SeriesPoint => {
    const t = aggregate(ctx, start, minOf(end, ctx.today));
    return {
      start,
      end,
      future: start > ctx.today,
      active: t.trainedDays > 0,
      pushups: t.pushups,
      seconds: t.sessionSec + t.cardioSec,
      km: t.meters / 1000,
      xp: t.xp,
    };
  };
  if (period.kind !== 'year') {
    const out: SeriesPoint[] = [];
    for (let day = period.start; day <= period.end; day = addDays(day, 1)) out.push(point(day, day));
    return out;
  }
  return Array.from({ length: 12 }, (_, i) => {
    const m = periodOf('month', monthStart(ymd(period.start)[0], i + 1));
    return point(m.start, m.end);
  });
}

/**
 * Builds the report of one period.
 * `today` is the current local day. While the period is unfinished, it is compared with the same
 * number of days of the period before, so a half week is not measured against a whole one.
 */
export function buildReport(data: AppData, ref: PeriodRef, today: DayKey, context?: ReportContext): Report {
  const ctx = context && context.today === today && context.data === data ? context : prepareReport(data, today);
  const period = periodOf(ref.kind, ref.start);
  const { kind, start, end } = period;
  const days = periodDays(period);
  const isCurrent = start <= today && today <= end;
  const upTo = minOf(end, today);
  const elapsed = start > today ? 0 : diffDays(start, upTo) + 1;

  const prevPeriod = shiftPeriod(period, -1);
  const partial = isCurrent;
  const compareEnd = partial
    ? minOf(prevPeriod.end, addDays(prevPeriod.start, Math.max(0, elapsed - 1)))
    : prevPeriod.end;

  const t = aggregate(ctx, start, upTo);
  const p = start > today ? aggregate(ctx, start, addDays(start, -1)) : aggregate(ctx, prevPeriod.start, compareEnd);

  const status: ReportStatus =
    start > today ? 'future' : !ctx.firstDay || end < ctx.firstDay ? 'beforeData' : !t.any ? 'empty' : 'ok';

  // Records
  const records = ctx.records.filter((r) => r.day >= start && r.day <= end);
  const beaten = records.filter((r) => r.previous > 0);
  const top = beaten[beaten.length - 1];

  // Training
  const planned = plannedDays(ctx, start, end);
  const rpeAvg = t.rpeN > 0 ? t.rpeSum / t.rpeN : t.setRpeN > 0 ? t.setRpeSum / t.setRpeN : null;
  const camTotal = t.camValid + t.camInvalid;
  const activeSeconds = t.sessionSec + t.cardioSec;

  // Endurance
  let bestPace: Report['endurance']['bestPace'];
  if (t.bestKmSec) bestPace = { secPerKm: t.bestKmSec, basis: 'km' };
  else if (t.bestRunSecPerKm) bestPace = { secPerKm: t.bestRunSecPerKm, basis: 'run' };

  // Food and water
  const profile = data.profile;
  // The same goals the home and food screens show; no calorie target for minors.
  const goals = ctx.derived.goalsOn(upTo);
  const food: Report['food'] = profile.foodEnabled
    ? {
        days: t.foodDays,
        avgKcal: mean(t.foodKcal, t.foodDays),
        kcalTarget: goals.energy.minor ? null : (goals.energy.kcal ?? null),
        avgProtein: mean(t.foodProtein, t.foodDays),
        proteinTarget: goals.proteinG,
      }
    : undefined;
  const water: Report['water'] = {
    days: t.waterDays,
    avgMl: mean(t.waterMl, t.waterDays),
    goalMl: goals.waterMl,
    goalVaries: data.water.some((w) => w.day >= start && w.day <= upTo && ctx.derived.goalsOn(w.day).waterMl !== goals.waterMl),
    daysAtGoal: t.waterGoalDays,
  };

  // Body: one value per day (the latest entry of the day wins).
  const weights = new Map<DayKey, { at: number; kg: number }>();
  for (const b of data.body) {
    if (b.day < start || b.day > upTo || typeof b.weightKg !== 'number' || !Number.isFinite(b.weightKg)) continue;
    const old = weights.get(b.day);
    if (!old || b.createdAt >= old.at) weights.set(b.day, { at: b.createdAt, kg: b.weightKg });
  }
  const weighDays = [...weights.keys()].sort();
  const firstW = weighDays[0];
  const lastW = weighDays[weighDays.length - 1];
  const body: Report['body'] = {
    weighIns: weighDays.length,
    first: firstW ? { day: firstW, kg: weights.get(firstW)!.kg } : null,
    last: lastW ? { day: lastW, kg: weights.get(lastW)!.kg } : null,
    delta: firstW && lastW && firstW !== lastW ? weights.get(lastW)!.kg - weights.get(firstW)!.kg : null,
  };

  // Progress
  const before = addDays(start, -1);
  const badgesBefore = fulfilledAsOf(ctx, before);
  const badgesEnd = fulfilledAsOf(ctx, upTo);
  const unlocked = [...badgesEnd].filter((id) => !badgesBefore.has(id)).sort();
  let plainBefore = 0;
  let plainIn = 0;
  for (const e of ctx.plainXp) {
    if (e.day < start) plainBefore += e.amount;
    else if (e.day <= upTo) plainIn += e.amount;
  }
  const xpGained = plainIn + badgeXpSum(unlocked);
  const levelStart = levelOf(plainBefore + badgeXpSum(badgesBefore));
  const levelEnd = levelOf(plainBefore + plainIn + badgeXpSum(badgesEnd));
  let longestStreak = 0;
  for (let day = start; day <= upTo; day = addDays(day, 1))
    longestStreak = Math.max(longestStreak, ctx.streakByDay.get(day) ?? 0);

  // Best day by XP, pushups as the tie breaker.
  let bestDay: Report['bestDay'];
  for (let day = start; day <= upTo; day = addDays(day, 1)) {
    const a = dayAgg(ctx, day);
    const seconds = a.sessionSec + a.cardioSec;
    if (a.xp <= 0 && seconds <= 0 && a.pushups <= 0) continue;
    const better =
      !bestDay ||
      a.xp > bestDay.xp ||
      (a.xp === bestDay.xp &&
        (a.pushups > bestDay.pushups || (a.pushups === bestDay.pushups && seconds > bestDay.seconds)));
    if (better) bestDay = { day, xp: a.xp, pushups: a.pushups, seconds };
  }

  // Comparison with the period before (badge XP of that period is replayed the same way)
  const prevBadgeXp =
    start > today
      ? 0
      : badgeXpSum(
          [...fulfilledAsOf(ctx, compareEnd)].filter(
            (id) => !fulfilledAsOf(ctx, addDays(prevPeriod.start, -1)).has(id),
          ),
        );
  const prevActive = p.trainedDays > 0;
  const hasPrevData = p.any && status !== 'future';
  const compare: Record<CompareKey, Compare> = {
    pushups: makeCompare(t.pushups, p.pushups, prevActive),
    sessions: makeCompare(t.sessions, p.sessions, prevActive),
    activeDays: makeCompare(t.trainedDays, p.trainedDays, prevActive),
    minutes: makeCompare(Math.round(activeSeconds / 60), Math.round((p.sessionSec + p.cardioSec) / 60), prevActive),
    kcal: makeCompare(Math.round(t.kcal), Math.round(p.kcal), prevActive),
    km: makeCompare(t.meters / 1000, p.meters / 1000, prevActive),
    xp: makeCompare(xpGained, p.xp + prevBadgeXp, p.xp > 0 || prevActive),
    avgKcal: makeCompare(mean(t.foodKcal, t.foodDays), mean(p.foodKcal, p.foodDays), p.foodDays > 0 && !!food),
    avgProtein: makeCompare(mean(t.foodProtein, t.foodDays), mean(p.foodProtein, p.foodDays), p.foodDays > 0 && !!food),
    avgWater: makeCompare(mean(t.waterMl, t.waterDays), mean(p.waterMl, p.waterDays), p.waterDays > 0),
  };

  const label = (() => {
    const [year, month] = ymd(start);
    const iso = isoWeekOf(start);
    return { year, month, isoWeek: iso.week, isoYear: iso.year };
  })();

  const training: Report['training'] = {
    sessions: t.sessions,
    sets: t.sets,
    activeDays: t.trainedDays,
    plannedDays: planned.elapsed,
    plannedDone: planned.done,
    plannedTotal: planned.total,
    checkins: t.checkins,
    activeSeconds,
    activeMinutes: Math.round(activeSeconds / 60),
    kcal: Math.round(t.kcal),
    pushups: t.pushups,
    bestSet: t.bestSet,
    records,
    newRecord: top ? { reps: top.reps, previous: top.previous, day: top.day } : undefined,
    rpeAvg,
    camera: { valid: t.camValid, invalid: t.camInvalid, share: camTotal > 0 ? t.camValid / camTotal : null },
  };
  const endurance: Report['endurance'] = {
    sessions: t.cardio,
    km: t.meters / 1000,
    seconds: t.cardioSec,
    minutes: Math.round(t.cardioSec / 60),
    runs: t.runs,
    walks: t.walks,
    rides: t.rides,
    other: t.others,
    bestPace,
  };
  const progress: Report['progress'] = {
    xp: xpGained,
    levelStart,
    levelEnd,
    levelsGained: Math.max(0, levelEnd - levelStart),
    longestStreak,
    currentStreak: ctx.streakByDay.get(upTo) ?? 0,
    badges: unlocked,
    quests: t.quests,
    challenges: t.challenges,
  };

  const report: Report = {
    kind,
    start,
    end,
    days,
    elapsed,
    isCurrent,
    status,
    label,
    firstDay: ctx.firstDay,
    previous: { start: prevPeriod.start, end: prevPeriod.end, compareEnd, partial, hasData: hasPrevData },
    hero:
      training.pushups > 0
        ? { metric: 'pushups', value: training.pushups }
        : training.activeMinutes > 0
          ? { metric: 'minutes', value: training.activeMinutes }
          : { metric: 'xp', value: progress.xp },
    training,
    endurance,
    food,
    water,
    body,
    progress,
    bestDay,
    series: buildSeries(ctx, period),
    compare,
    highlights: [],
  };
  if (status === 'ok') report.highlights = buildHighlights(report);
  return report;
}

// ---------------------------------------------------------------------------------------------------------------
// Highlight sentences. Each rule looks at numbers only; a sentence exists exactly when its condition holds.

const IMPROVE_KEYS = ['pushups', 'minutes', 'km', 'sessions', 'activeDays', 'xp'] as const;

function buildHighlights(r: Report): Highlight[] {
  const R = REPORT_RULES;
  const list: Highlight[] = [];
  const add = (id: HighlightId, tone: Highlight['tone'], text: string) => list.push({ id, tone, text });
  const vs = r.previous.partial ? rep.vsPartial[r.kind] : rep.vs[r.kind];

  if (r.training.newRecord)
    add('record', 'good', highlightTexts.record(r.training.newRecord.reps, r.training.newRecord.previous));

  // Biggest improvement against the period before.
  let best: { key: (typeof IMPROVE_KEYS)[number]; pct: number } | undefined;
  for (const key of IMPROVE_KEYS) {
    const c = r.compare[key];
    if (c.pct === null || c.value === null || c.previous === null || c.previous <= 0 || c.pct < R.improvePct) continue;
    if (!best || c.pct > best.pct) best = { key, pct: c.pct };
  }
  if (best) {
    const c = r.compare[best.key];
    add(
      'improve',
      'good',
      highlightTexts.improve(
        highlightTexts.what[best.key],
        best.pct,
        c.value!,
        c.previous!,
        best.key === 'km' ? 1 : 0,
        vs,
      ),
    );
  }

  if (r.progress.levelsGained >= 1)
    add('level', 'good', highlightTexts.level(r.progress.levelEnd, r.progress.levelsGained));
  if (r.progress.badges.length >= 1) add('badges', 'good', highlightTexts.badges(r.progress.badges.length));

  const { plannedDays: planned, plannedDone: done } = r.training;
  if (planned >= R.consistencyMinPlanned && done === planned)
    add('consistency', 'good', highlightTexts.consistencyAll(planned));
  else if (planned >= R.consistencyMostMinPlanned && done / planned >= R.consistencyMostShare) {
    add('consistency', 'good', highlightTexts.consistencyMost(done, planned));
  }

  if (r.progress.longestStreak >= R.streakMin) add('streak', 'good', highlightTexts.streak(r.progress.longestStreak));

  const food = r.food;
  const elapsedDays = Math.max(1, r.elapsed);
  if (food && food.days >= R.loggingMinDays && food.days / elapsedDays >= R.loggingMinShare) {
    add('logging', 'good', highlightTexts.logging(food.days, elapsedDays));
  }
  if (r.progress.quests >= R.questsMin) add('quests', 'good', highlightTexts.quests(r.progress.quests));

  const { first, last, delta } = r.body;
  if (first && last && delta !== null && Math.abs(delta) >= R.weightMinKg)
    add('weight', 'info', highlightTexts.weight(first.kg, last.kg, delta));

  if (r.bestDay && r.training.activeDays >= 2) {
    add(
      'bestDay',
      'info',
      highlightTexts.bestDay(r.bestDay.day, r.bestDay.pushups, Math.round(r.bestDay.seconds / 60), r.bestDay.xp),
    );
  }
  if (r.training.activeDays >= 1)
    add('summary', 'info', highlightTexts.summary(r.training.activeDays, r.training.activeMinutes));

  // At most one gentle hint, and only when the numbers show a gap.
  const hints: Highlight[] = [];
  if (
    food &&
    food.days >= R.hintMinDays &&
    food.avgProtein !== null &&
    food.proteinTarget > 0 &&
    food.avgProtein < food.proteinTarget * R.proteinGap
  ) {
    hints.push({
      id: 'hintProtein',
      tone: 'hint',
      text: highlightTexts.hintProtein(Math.round(food.avgProtein), food.proteinTarget),
    });
  }
  const w = r.water;
  if (w.days >= R.hintMinDays && w.avgMl !== null && w.goalMl > 0 && w.avgMl < w.goalMl * R.waterGap) {
    hints.push({ id: 'hintWater', tone: 'hint', text: highlightTexts.hintWater(w.avgMl, w.goalMl) });
  }
  if (r.kind === 'week' && r.training.activeDays >= R.restDaysInWeek) {
    hints.push({ id: 'hintRest', tone: 'hint', text: highlightTexts.hintRest() });
  }
  if (r.kind !== 'year' && r.training.activeDays >= R.enduranceMinTrainingDays && r.endurance.sessions === 0) {
    hints.push({ id: 'hintEndurance', tone: 'hint', text: highlightTexts.hintEndurance() });
  }

  const hint = hints[0];
  const keep = hint ? R.maxHighlights - 1 : R.maxHighlights;
  return [...list.slice(0, keep), ...(hint ? [hint] : [])];
}
