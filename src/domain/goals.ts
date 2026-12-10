/**
 * Daily goals that fit the person and grow with them: energy, protein, water, the extra push-ups of a day and the
 * size of the quests. Like XP, nothing here is stored: the goals of every week are replayed from the history, so two
 * devices always agree and a deleted entry simply changes the outcome. Only two switches live in the profile
 * (autoGoals, waterManual) next to the manual targets that existed before.
 */
import type { AppData, DayKey, DayPlanType, Profile } from './types';
import { addDays, weekStart } from './dates';
import { ageFrom, energyTargets, isMinor, proteinTarget, type EnergyTargets } from './nutrition';
import { dailyQuestIds, dayValues, questProgress, targetFor, type DayIndex, type QuestContext } from './quests';
import { planFor } from './schedule';
import { RECORD_PUSHUPS } from './exercises';
import { countedReps } from './stats';
import { clamp } from './util';

export const GOALS = {
  /** Before this day the old fixed goals stay in force, so XP earned earlier never changes. */
  since: '2026-12-10' as DayKey,
  water: { mlPerKg: 35, trainingBonusMl: 400, minMl: 1500, maxMl: 3500, minorMaxMl: 3000, fallbackMl: 2000, stepMl: 100, roundMl: 100 },
  protein: { basePerKg: 1.2, topPerKg: 1.6, minPerKg: 1.0, maxPerKg: 2.0, minorMaxPerKg: 1.6, stepG: 5, fallbackG: 90, minorFallbackG: 70, minG: 40 },
  /** Extra push-ups on training days without a push-up session, as a share of the current best. */
  push: { share: 0.5, step: 0.08, min: 5, max: 60 },
  quest: { step: 0.06 },
  /** Steps a goal may move away from its base, down and up. */
  levels: { min: -3, max: 4 },
  /** A goal rises after a week with this many days reached and falls after this many tracked days with at most one hit. */
  raiseAfterHits: 4,
  lowerAfterTracked: 3,
  activity: { base: 1.25, perDay: 0.08, max: 1.75, minorMin: 1.4, maxStepPerWeek: 0.05, windowDays: 28 },
} as const;

export type GoalKey = 'water' | 'protein' | 'push' | 'quest';
export type GoalLevels = Record<GoalKey, number>;

/** Why a goal has its value, most important reason first. */
export type GoalWhy = 'manual' | 'fallback' | 'raised' | 'lowered' | 'body' | 'legacy';
export type MissingField = 'weightKg' | 'heightCm' | 'birthYear';

export interface DayGoals {
  /** False when the user switched the automatic goals off or the day lies before their start. */
  auto: boolean;
  waterMl: number;
  proteinG: number;
  /** Extra push-ups for a training day without a push-up session. 0 on rest days. */
  pushups: number;
  questFactor: number;
  energy: EnergyTargets;
  levels: GoalLevels;
  why: Record<'water' | 'protein' | 'kcal' | 'push', GoalWhy>;
  /** The water goal contains the bonus of a training day. */
  trainingDay: boolean;
  weightKg?: number;
  /** Training days per week the energy is based on. */
  activeDaysPerWeek: number;
  /** Body data that would make the goals more personal. */
  missing: MissingField[];
}

export interface WeekReview {
  week: DayKey;
  hits: Record<GoalKey, number>;
  tracked: Record<GoalKey, number>;
  active: boolean;
  before: GoalLevels;
  after: GoalLevels;
}

export interface GoalInput {
  data: AppData;
  index: DayIndex;
  today: DayKey;
  implausible: ReadonlySet<string>;
  trainingDays: ReadonlySet<DayKey>;
  /** Best push-up set before a day. */
  maxOn: (day: DayKey) => number;
  /** Overrides GOALS.since (for tests). */
  since?: DayKey;
}

export interface GoalTimeline {
  on: (day: DayKey) => DayGoals;
  today: DayGoals;
  reviews: WeekReview[];
}

const ZERO: GoalLevels = { water: 0, protein: 0, push: 0, quest: 0 };
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** Best plausible push-up set before a day (the same rule the plan uses), found by binary search. */
export function bestBefore(data: Pick<AppData, 'sets' | 'profile'>, implausible: ReadonlySet<string>) {
  const steps: { day: DayKey; best: number }[] = [];
  let running = data.profile.startMaxPushups;
  const sets = data.sets.filter((s) => !implausible.has(s.id) && RECORD_PUSHUPS.has(s.exerciseId)).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  for (const s of sets) {
    const reps = countedReps(s);
    if (reps <= running) continue;
    running = reps;
    steps.push({ day: s.day, best: running });
  }
  return (day: DayKey) => {
    let lo = 0;
    let hi = steps.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (steps[mid]!.day < day) lo = mid + 1;
      else hi = mid;
    }
    return lo > 0 ? steps[lo - 1]!.best : data.profile.startMaxPushups;
  };
}

/** Activity factor that moves smoothly with the real training days per week instead of jumping between classes. */
export function activityFor(daysPerWeek: number, minor: boolean): number {
  const a = GOALS.activity;
  return clamp(a.base + a.perDay * clamp(daysPerWeek, 0, 7), minor ? a.minorMin : a.base, a.max);
}

export function waterBase(weightKg: number | undefined, minor: boolean): number {
  const w = GOALS.water;
  if (!weightKg) return w.fallbackMl;
  return clamp(roundTo(weightKg * w.mlPerKg, w.roundMl), w.minMl, minor ? w.minorMaxMl : w.maxMl);
}

export function proteinBase(weightKg: number | undefined, daysPerWeek: number, minor: boolean): number {
  const p = GOALS.protein;
  if (!weightKg) return minor ? p.minorFallbackG : p.fallbackG;
  // From 1.2 g/kg with one training day a week to 1.6 g/kg with five.
  const perKg = clamp(p.basePerKg + 0.1 * (daysPerWeek - 1), p.basePerKg, p.topPerKg);
  return Math.max(p.minG, roundTo(weightKg * perKg, p.stepG));
}

const isTraining = (type: DayPlanType) => type !== 'rest' && type !== 'mobility';

interface WeekBase {
  levels: GoalLevels;
  weightKg?: number;
  daysPerWeek: number;
  activity: number;
}

function resolve(profile: Profile, base: WeekBase, day: DayKey, type: DayPlanType, max: number): DayGoals {
  const year = Number(day.slice(0, 4));
  const minor = isMinor(profile, year);
  const { levels, weightKg } = base;
  const w = GOALS.water;
  const p = GOALS.protein;
  const training = isTraining(type);

  const waterManual = profile.waterManual === true;
  const waterCeil = minor ? w.minorMaxMl : w.maxMl;
  const water = waterManual
    ? profile.waterGoalMl
    : clamp(waterBase(weightKg, minor) + levels.water * w.stepMl, w.minMl, waterCeil) + (training ? w.trainingBonusMl : 0);

  const proteinManual = !!profile.proteinTargetOverride;
  const proteinCeil = weightKg ? roundTo(weightKg * (minor ? p.minorMaxPerKg : p.maxPerKg), p.stepG) : (minor ? p.minorFallbackG : p.fallbackG) + 20;
  const proteinFloor = weightKg ? Math.max(p.minG, roundTo(weightKg * p.minPerKg, p.stepG)) : p.minG;
  const protein = proteinManual
    ? Math.round(profile.proteinTargetOverride!)
    : clamp(proteinBase(weightKg, base.daysPerWeek, minor) + levels.protein * p.stepG, proteinFloor, Math.max(proteinFloor, proteinCeil));

  const push = GOALS.push;
  const pushups = training && max >= 2 ? clamp(roundTo(max * push.share * (1 + levels.push * push.step), 5), push.min, push.max) : 0;

  const energy = energyTargets(profile, weightKg, year, { activity: base.activity, protein });
  const missing: MissingField[] = [];
  if (!weightKg) missing.push('weightKg');
  if (!profile.heightCm) missing.push('heightCm');
  if (!profile.birthYear) missing.push('birthYear');
  const moved = (level: number): GoalWhy => (level > 0 ? 'raised' : level < 0 ? 'lowered' : 'body');

  return {
    auto: true,
    waterMl: water,
    proteinG: protein,
    pushups,
    questFactor: 1 + levels.quest * GOALS.quest.step,
    energy,
    levels,
    why: {
      water: waterManual ? 'manual' : !weightKg ? 'fallback' : moved(levels.water),
      protein: proteinManual ? 'manual' : !weightKg ? 'fallback' : moved(levels.protein),
      kcal: !minor && profile.kcalTargetOverride ? 'manual' : energy.personal ? 'body' : 'fallback',
      push: moved(levels.push),
    },
    trainingDay: training && !waterManual,
    weightKg,
    activeDaysPerWeek: base.daysPerWeek,
    missing,
  };
}

/** The fixed goals from before the automatic ones, and for users who switched them off. */
function legacy(profile: Profile, day: DayKey): DayGoals {
  const energy = energyTargets(profile, profile.weightKg, Number(day.slice(0, 4)));
  return {
    auto: false,
    waterMl: profile.waterGoalMl,
    proteinG: proteinTarget(profile),
    pushups: 0,
    questFactor: 1,
    energy,
    levels: ZERO,
    why: { water: 'legacy', protein: 'legacy', kcal: 'legacy', push: 'legacy' },
    trainingDay: false,
    weightKg: profile.weightKg,
    activeDaysPerWeek: profile.trainingDays.length,
    missing: [],
  };
}

const stepLevel = (level: number, delta: number) => clamp(level + delta, GOALS.levels.min, GOALS.levels.max);

/** Replays all weeks since the start and returns the goals of any day. */
export function goalTimeline(input: GoalInput): GoalTimeline {
  const { data, index, today, implausible } = input;
  const profile = data.profile;
  const since = input.since ?? GOALS.since;
  const off = profile.autoGoals === false;

  const weights = data.body.filter((b) => b.weightKg).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.createdAt - b.createdAt));
  const weightOn = (day: DayKey): number | undefined => {
    let found: number | undefined;
    for (const b of weights) {
      if (b.day > day) break;
      found = b.weightKg;
    }
    return found ?? profile.weightKg ?? weights[0]?.weightKg;
  };

  const sortedTraining = [...input.trainingDays].sort();
  const firstTraining = sortedTraining[0];
  const daysPerWeekBefore = (monday: DayKey): number => {
    const from = addDays(monday, -GOALS.activity.windowDays);
    // Too little history says nothing yet: take what the user planned.
    if (!firstTraining || firstTraining > addDays(monday, -14)) return profile.trainingDays.length;
    let n = 0;
    for (const d of sortedTraining) if (d >= from && d < monday) n++;
    return n / (GOALS.activity.windowDays / 7);
  };

  const firstDay = [...index.keys()].sort()[0] ?? today;
  const startWeek = weekStart(firstDay > since ? firstDay : since);
  const thisWeek = weekStart(today);
  const bases = new Map<DayKey, WeekBase>();
  const reviews: WeekReview[] = [];

  if (!off) {
    let levels: GoalLevels = { ...ZERO };
    let lastActivity: number | undefined;
    for (let monday = startWeek; monday <= thisWeek; monday = addDays(monday, 7)) {
      const sunday = addDays(monday, 6);
      const minor = isMinor(profile, Number(monday.slice(0, 4)));
      const daysPerWeek = daysPerWeekBefore(monday);
      let activity = activityFor(daysPerWeek, minor);
      // Energy never jumps: the factor moves a small step per week.
      if (lastActivity !== undefined) activity = clamp(activity, lastActivity - GOALS.activity.maxStepPerWeek, lastActivity + GOALS.activity.maxStepPerWeek);
      lastActivity = activity;
      const base: WeekBase = { levels, weightKg: weightOn(sunday < today ? sunday : today), daysPerWeek, activity };
      bases.set(monday, base);
      if (sunday >= today) break;

      // Review of the finished week decides the levels of the next one.
      const hits: Record<GoalKey, number> = { water: 0, protein: 0, push: 0, quest: 0 };
      const tracked: Record<GoalKey, number> = { water: 0, protein: 0, push: 0, quest: 0 };
      let active = false;
      for (let i = 0; i < 7; i++) {
        const day = addDays(monday, i);
        const bucket = index.get(day);
        const planned = planFor(data.plan, day);
        const max = input.maxOn(day);
        const goals = resolve(profile, base, day, planned.type, max);
        if (goals.pushups > 0 && !planned.vacation) tracked.push++;
        if (!bucket) continue;
        active = true;
        const values = dayValues(index, day, implausible);
        if (values.water > 0) {
          tracked.water++;
          if (values.water >= goals.waterMl) hits.water++;
        }
        if (bucket.food.length) {
          tracked.protein++;
          if (values.protein >= goals.proteinG) hits.protein++;
        }
        if (goals.pushups > 0 && values.pushups >= goals.pushups) hits.push++;
        const ctx: QuestContext = { max, dayType: planned.type, foodEnabled: profile.foodEnabled, goals };
        for (const id of dailyQuestIds(day, ctx)) {
          tracked.quest++;
          if (questProgress(id, values) >= targetFor(id, ctx, data)) hits.quest++;
        }
      }

      const next: GoalLevels = { ...levels };
      if (!active) {
        // After a week away every raised goal comes one step back, so the return is easy.
        for (const key of Object.keys(next) as GoalKey[]) if (next[key] > 0) next[key]--;
      } else {
        for (const key of ['water', 'protein'] as const) {
          if (key === 'water' ? profile.waterManual : profile.proteinTargetOverride) continue;
          if (hits[key] >= GOALS.raiseAfterHits) next[key] = stepLevel(next[key], 1);
          else if (tracked[key] >= GOALS.lowerAfterTracked && hits[key] <= 1) next[key] = stepLevel(next[key], -1);
        }
        if (tracked.push >= 2 && hits.push >= Math.min(3, tracked.push)) next.push = stepLevel(next.push, 1);
        else if (tracked.push >= 3 && hits.push <= 1) next.push = stepLevel(next.push, -1);
        // Three quests a day: at least three days with entries before the quests move.
        if (tracked.quest >= 9) {
          const share = hits.quest / tracked.quest;
          if (share >= 0.6) next.quest = stepLevel(next.quest, 1);
          else if (share < 0.25) next.quest = stepLevel(next.quest, -1);
        }
      }
      reviews.push({ week: monday, hits, tracked, active, before: levels, after: next });
      levels = next;
    }
  }

  const cache = new Map<DayKey, DayGoals>();
  const old = new Map<string, DayGoals>();
  const legacyOn = (day: DayKey) => {
    const year = day.slice(0, 4);
    let goals = old.get(year);
    if (!goals) old.set(year, (goals = legacy(profile, day)));
    return goals;
  };
  const on = (day: DayKey): DayGoals => {
    const hit = cache.get(day);
    if (hit) return hit;
    const monday = weekStart(day);
    // Days after today use the running week.
    const base = bases.get(monday > thisWeek ? thisWeek : monday);
    const goals = off || day < since || !base ? legacyOn(day) : resolve(profile, base, day, planFor(data.plan, day).type, input.maxOn(day));
    cache.set(day, goals);
    return goals;
  };

  return { on, today: on(today), reviews };
}

/** Days on which the protein and the water goal of that day were reached (for badges). */
export function goalDays(index: DayIndex, timeline: Pick<GoalTimeline, 'on'>, implausible: ReadonlySet<string>): { protein: number; water: number } {
  let protein = 0;
  let water = 0;
  for (const [day, bucket] of index) {
    if (!bucket.food.length && !bucket.water.length) continue;
    const values = dayValues(index, day, implausible);
    const goals = timeline.on(day);
    if (goals.proteinG > 0 && values.protein >= goals.proteinG) protein++;
    if (goals.waterMl > 0 && values.water >= goals.waterMl) water++;
  }
  return { protein, water };
}

export const ageOf = (profile: Pick<Profile, 'birthYear'>, day: DayKey) => ageFrom(profile.birthYear, Number(day.slice(0, 4)));
