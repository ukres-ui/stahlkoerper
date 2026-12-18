/**
 * The pool the daily quests are chosen from. Every entry knows its area (colour), on which days and at which levels it may be
 * offered, whether the data it needs exists, how big it is at a level and how far the day has come. The choice itself is made
 * in quest-board.ts.
 *
 * Rules every entry keeps: what is offered and how big it is comes from the days BEFORE the day and from the profile
 * (so a quest never changes while the day goes on), the progress comes from the day itself.
 */
import type { AppData, DayKey, DayPlanType, FocusId, SetLog } from './types';
import { ALL_PUSHUPS, EXERCISES, PLANKS, RECORD_PUSHUPS, exercise, isAvailable, type ExerciseFamily, type Muscle } from './exercises';
import { addDays, weekday } from './dates';
import { countedReps } from './stats';
import { hashString } from './util';
import { proteinTarget } from './nutrition';
import { before, plankBefore, type QuestHistory } from './quest-history';
import { type DayBucket, type DayIndex, type QuestArea, type QuestArg, type QuestContext, type QuestKind, type QuestLevel, type QuestPart } from './quest-data';

/** Everything an entry may look at. */
export interface QuestEnv {
  data: AppData;
  index: DayIndex;
  day: DayKey;
  ctx: QuestContext;
  implausible: ReadonlySet<string>;
  history: QuestHistory;
  /** A rest or mobility day: no heavy load is asked for. */
  rest: boolean;
  minor: boolean;
  /** The best push-up set before the day, at least 3. */
  m: number;
  /** Size factor from the goals (1 without). */
  f: number;
  facts: DayFacts;
  /** What was worked out for this day already (the same lookups are needed to offer, size and suggest a quest). */
  memo?: Map<string, unknown>;
}

export interface QuestSpec {
  target: number;
  level: QuestLevel;
  arg?: QuestArg;
}

export interface Measured {
  progress: number;
  parts?: QuestPart[];
}

export interface QuestDef<I = unknown> {
  kind: QuestKind;
  area: QuestArea;
  /** Entries of one group meet at most `GROUP_CAP` times on a day (several push-up quests, two water quests ...). */
  group: string;
  /** Levels on training days. */
  levels: readonly QuestLevel[];
  /** Levels on rest days; unset: not offered on rest days (heavy). */
  restLevels?: readonly QuestLevel[];
  /** May be the main quest of the day. */
  main?: boolean;
  weight: number;
  /** Multiplies the weight on days of this plan type. */
  affinity?: Partial<Record<DayPlanType, number>>;
  /** Undefined: not offered today (the data it needs is missing). */
  offer(env: QuestEnv): I | undefined;
  build(env: QuestEnv, info: I, level: QuestLevel): Omit<QuestSpec, 'level'>;
  measure(env: QuestEnv, spec: QuestSpec): Measured;
}

// ---- The facts of one day ----

export interface DayFacts {
  /** Plausible sets with something done, in the order they were done. */
  sets: SetLog[];
  pushSets: SetLog[];
  pushups: number;
  /** Best counted set of a record variant. */
  bestPush: number;
  plankSec: number;
  bestPlank: number;
  /** Sessions and endurance together (what the old movement quest counts). */
  moveMin: number;
  /** Endurance only: endurance entries and sets of the endurance family. */
  cardioMin: number;
  km: number;
  /** Longest single endurance entry in minutes. */
  longestCardioMin: number;
  strengthSets: number;
  families: Set<ExerciseFamily>;
  mobilitySec: number;
  checkin: boolean;
  protein: number;
  meals: number;
  /** Protein of each meal of the day. */
  mealProtein: number[];
  waterMl: number;
  drinks: number[];
  weighed: boolean;
  /** Minute of the day (local time) of the first thing done; unset when nothing is timed. */
  firstMinute?: number;
}

const STRENGTH: ReadonlySet<ExerciseFamily> = new Set(['push', 'core', 'legs', 'pull', 'arms']);

export function dayFacts(bucket: DayBucket, implausible: ReadonlySet<string>): DayFacts {
  const sets = bucket.sets
    .filter((s) => !implausible.has(s.id) && ((s.reps ?? 0) > 0 || (s.seconds ?? 0) > 0))
    .sort((a, b) => a.at - b.at || a.createdAt - b.createdAt);
  const families = new Set<ExerciseFamily>();
  const times: number[] = [];
  let pushups = 0;
  let bestPush = 0;
  let plankSec = 0;
  let bestPlank = 0;
  let strengthSets = 0;
  let mobilitySets = 0;
  let cardioSetSec = 0;
  const pushSets: SetLog[] = [];
  for (const s of sets) {
    if (s.at > 0) times.push(s.at);
    const ex = EXERCISE.get(s.exerciseId);
    if (ALL_PUSHUPS.has(s.exerciseId)) {
      const reps = countedReps(s);
      pushSets.push(s);
      pushups += reps;
      if (RECORD_PUSHUPS.has(s.exerciseId)) bestPush = Math.max(bestPush, reps);
    }
    if (PLANKS.has(s.exerciseId)) {
      plankSec += s.seconds ?? 0;
      bestPlank = Math.max(bestPlank, s.seconds ?? 0);
    }
    if (!ex) continue;
    if (STRENGTH.has(ex.family)) {
      strengthSets++;
      families.add(ex.family);
    } else if (ex.family === 'cardio') {
      cardioSetSec += s.seconds ?? 0;
      families.add('cardio');
    } else if (ex.family === 'mobility') mobilitySets += s.seconds ?? 0;
  }

  let sessionSec = 0;
  let mobilitySessionSec = 0;
  for (const w of bucket.sessions) {
    sessionSec += w.activeSeconds;
    if (w.templateId === 'mobility') mobilitySessionSec += w.activeSeconds;
    if (w.startedAt > 0) times.push(w.startedAt);
  }
  let cardioSec = 0;
  let longest = 0;
  let meters = 0;
  for (const c of bucket.cardio) {
    cardioSec += c.movingSeconds;
    longest = Math.max(longest, c.movingSeconds);
    meters += c.distanceM ?? 0;
    if (c.startedAt > 0) times.push(c.startedAt);
  }
  if (cardioSec >= 300) families.add('cardio');
  for (const c of bucket.checkins) if (c.createdAt > 0) times.push(c.createdAt);

  const meals = new Map<string, number>();
  let protein = 0;
  for (const f of bucket.food) {
    const p = (f.snapshot.protein * f.grams) / 100;
    protein += p;
    meals.set(f.meal, (meals.get(f.meal) ?? 0) + p);
  }
  const drinks = bucket.water.map((w) => w.ml);
  const first = times.length ? Math.min(...times) : undefined;
  const at = first === undefined ? undefined : new Date(first);

  return {
    sets,
    pushSets,
    pushups,
    bestPush,
    plankSec,
    bestPlank,
    moveMin: (sessionSec + cardioSec) / 60,
    cardioMin: (cardioSec + cardioSetSec) / 60,
    km: meters / 1000,
    longestCardioMin: longest / 60,
    strengthSets,
    families,
    mobilitySec: Math.max(mobilitySets, mobilitySessionSec),
    checkin: bucket.checkins.length > 0,
    protein,
    meals: meals.size,
    mealProtein: [...meals.values()],
    waterMl: drinks.reduce((a, b) => a + b, 0),
    drinks,
    weighed: bucket.body.some((b) => b.weightKg),
    firstMinute: at ? at.getHours() * 60 + at.getMinutes() : undefined,
  };
}

// ---- Small helpers ----

const ALL: readonly QuestLevel[] = ['easy', 'normal', 'hard'];
const LIGHT: readonly QuestLevel[] = ['easy', 'normal'];
const EASY: readonly QuestLevel[] = ['easy'];
const HARD: readonly QuestLevel[] = ['hard'];

const pick = <T>(level: QuestLevel, easy: T, normal: T, hard: T): T => (level === 'easy' ? easy : level === 'normal' ? normal : hard);
const round5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);
const clampTo = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const def = <I>(d: QuestDef<I>): QuestDef => d as unknown as QuestDef;

/** Most quests of a group on one day. Push-up quests may meet twice, everything else once. */
export const GROUP_CAP: Record<string, number> = { push: 2 };
/** Most quests of one area on one day. */
export const AREA_CAP = 2;

const EXERCISE = new Map(EXERCISES.map((e) => [e.id as string, e]));

function remember<T>(env: { memo?: Map<string, unknown> }, key: string, make: () => T): T {
  if (!env.memo) return make();
  if (!env.memo.has(key)) env.memo.set(key, make());
  return env.memo.get(key) as T;
}

const FOCUS_GROUPS: readonly [FocusId, readonly Muscle[]][] = [
  ['legs', ['quads', 'hamstrings', 'glutes', 'calves']],
  ['back', ['back', 'lowerback']],
  ['arms', ['biceps', 'triceps']],
  ['sixpack', ['abs', 'obliques']],
  ['shoulders', ['shoulders']],
  ['chest', ['chest']],
];
export const focusMuscles = (group: FocusId): readonly Muscle[] => FOCUS_GROUPS.find(([g]) => g === group)?.[1] ?? [];

/** The same rule as the muscle page (ui/muscles/weak.ts), but looking only at the 21 days before the day. */
const WEAK = { days: 21, minTrainingDays: 3, minSets: 4, share: 0.25 } as const;

export const weakGroupBefore = (env: Pick<QuestEnv, 'index' | 'day' | 'implausible' | 'memo'>): FocusId | undefined => remember(env, 'weak', () => findWeakGroup(env));

function findWeakGroup(env: Pick<QuestEnv, 'index' | 'day' | 'implausible'>): FocusId | undefined {
  const trained = new Set<DayKey>();
  const count = new Map<FocusId, number>();
  for (let i = 1; i <= WEAK.days; i++) {
    const day = addDays(env.day, -i);
    const bucket = env.index.get(day);
    if (!bucket) continue;
    for (const s of bucket.sets) {
      const ex = EXERCISE.get(s.exerciseId);
      if (!ex || ex.family === 'mobility' || env.implausible.has(s.id)) continue;
      trained.add(day);
      for (const [group, muscles] of FOCUS_GROUPS) if (ex.muscles.some((m) => muscles.includes(m))) count.set(group, (count.get(group) ?? 0) + 1);
    }
  }
  if (trained.size < WEAK.minTrainingDays) return undefined;
  const best = Math.max(0, ...count.values());
  const limit = Math.max(WEAK.minSets, best * WEAK.share);
  return FOCUS_GROUPS.map(([group]) => ({ group, sets: count.get(group) ?? 0 }))
    .filter((g) => g.sets < limit)
    .sort((a, b) => a.sets - b.sets)[0]?.group;
}

/** The pyramid of a step size and a height: 1-2-3-2-1 times the step. */
export function pyramidSteps(step: number, height: number): number[] {
  const steps: number[] = [];
  for (let i = 0; i < 2 * height - 1; i++) steps.push((i < height ? i + 1 : 2 * height - 1 - i) * step);
  return steps;
}

/** How many steps of the pyramid the sets of the day reach, one set per step, in the order they were done. */
export function pyramidProgress(sets: readonly SetLog[], steps: readonly number[]): number {
  let at = 0;
  for (const s of sets) {
    if (at >= steps.length) break;
    if (countedReps(s) >= steps[at]!) at++;
  }
  return at;
}

/** Repetitions of a camera set inside the time limit, from the times the camera noted for each repetition. */
export function repsWithin(set: SetLog, seconds: number): number {
  const times = set.repTimes;
  if (set.source !== 'camera' || !times?.length) return 0;
  return Math.min(countedReps(set), times.filter((t) => t <= seconds * 1000).length);
}

/** Exercises never done before the day that fit the equipment; the entry level ones first. */
export function newExerciseCandidates(env: Pick<QuestEnv, 'data' | 'history' | 'day' | 'memo'>, mobilityOnly: boolean) {
  return remember(env, `new:${mobilityOnly}`, () =>
    EXERCISES.filter((ex) => {
      if ((ex.family === 'mobility') !== mobilityOnly) return false;
      return isAvailable(ex, env.data.profile.equipment) && !before(env.history.firstExercise.get(ex.id), env.day);
    }),
  );
}

function suggestExercise(env: QuestEnv, mobilityOnly: boolean): string | undefined {
  const all = newExerciseCandidates(env, mobilityOnly);
  const gentle = all.filter((ex) => !ex.easier || before(env.history.firstExercise.get(ex.easier), env.day));
  const pool = gentle.length ? gentle : all;
  return pool.length ? pool[hashString(`new:${env.day}`) % pool.length]!.id : undefined;
}

/** Typical length (km) and duration (minutes) of the last endurance entries before the day. */
const typicalCardio = (env: QuestEnv) => remember(env, 'cardio', () => findTypicalCardio(env));

function findTypicalCardio(env: QuestEnv): { km: number; minutes: number } {
  const km: number[] = [];
  const minutes: number[] = [];
  for (let i = 1; i <= 60 && minutes.length < 8; i++) {
    for (const c of env.index.get(addDays(env.day, -i))?.cardio ?? []) {
      if (c.movingSeconds < 120) continue;
      minutes.push(c.movingSeconds / 60);
      if ((c.distanceM ?? 0) >= 300) km.push(c.distanceM! / 1000);
    }
  }
  const avg = (v: number[], fallback: number) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : fallback);
  return { km: avg(km, 2), minutes: avg(minutes, 20) };
}

const roundHalf = (v: number) => Math.round(v * 2) / 2;

// ---- The pool ----

export const POOL: readonly QuestDef[] = [
  // Kraft
  def<true>({
    kind: 'pushTotal',
    area: 'kraft',
    group: 'push',
    levels: ALL,
    main: true,
    weight: 0.8,
    affinity: { push: 1.4, core: 0.8, run: 0.4 },
    offer: () => true,
    build: (env, _i, level) => ({ target: round5(Math.min(250, env.m * 2.5 * env.f * pick(level, 0.6, 1, 1.5))) }),
    measure: (env) => ({ progress: env.facts.pushups }),
  }),
  def<true>({
    kind: 'pushLight',
    area: 'kraft',
    group: 'push',
    levels: ALL,
    restLevels: LIGHT,
    weight: 0.6,
    offer: () => true,
    build: (env, _i, level) => ({ target: round5(Math.min(50, env.m * 0.8 * env.f * pick(level, 0.6, 1, 1.4))) }),
    measure: (env) => ({ progress: env.facts.pushups }),
  }),
  def<true>({
    kind: 'plankTotal',
    area: 'kraft',
    group: 'plank',
    levels: ALL,
    weight: 0.7,
    affinity: { core: 2, push: 1, run: 0.5 },
    offer: () => true,
    build: (env, _i, level) => {
      const base = env.m < 15 ? 60 : env.m < 40 ? 120 : 180;
      return { target: Math.max(20, Math.round((base * env.f * pick(level, 0.6, 1, 1.5)) / 10) * 10) };
    },
    measure: (env) => ({ progress: env.facts.plankSec }),
  }),
  def<{ best: number }>({
    kind: 'plankHold',
    area: 'kraft',
    group: 'plank',
    levels: ALL,
    main: true,
    weight: 1,
    affinity: { core: 2, push: 0.9, run: 0.4 },
    offer: (env) => {
      const best = plankBefore(env.history, env.day);
      return best >= 15 ? { best } : undefined;
    },
    build: (env, info, level) => ({ target: Math.max(15, round5(info.best * pick(level, 0.5, 0.75, 1) * env.f)) }),
    measure: (env) => ({ progress: env.facts.bestPlank }),
  }),
  def<true>({
    kind: 'pyramid',
    area: 'kraft',
    group: 'push',
    levels: ALL,
    main: true,
    weight: 1,
    affinity: { push: 1.3, core: 0.7, run: 0.3 },
    offer: () => true,
    build: (env, _i, level) => {
      const height = pick(level, 2, 3, 4);
      const peak = env.m * pick(level, 0.35, 0.55, 0.7) * env.f;
      const step = Math.max(1, Math.round(peak / height));
      return { target: 2 * height - 1, arg: { step, height } };
    },
    measure: (env, spec) => ({ progress: pyramidProgress(env.facts.pushSets, pyramidSteps(spec.arg?.step ?? 1, spec.arg?.height ?? 2)) }),
  }),
  def<true>({
    kind: 'tempo',
    area: 'kraft',
    group: 'push',
    levels: ALL,
    main: true,
    weight: 0.9,
    affinity: { push: 1.2, core: 0.6, run: 0.3 },
    offer: (env) => (before(env.history.firstTimedCamera, env.day) ? true : undefined),
    build: (env, _i, level) => {
      const reps = Math.max(5, Math.round(env.m * pick(level, 0.6, 0.75, 0.9) * env.f));
      const seconds = Math.max(15, Math.ceil((reps * pick(level, 3.2, 2.6, 2)) / 5) * 5);
      return { target: reps, arg: { seconds } };
    },
    measure: (env, spec) => ({ progress: env.facts.pushSets.reduce((best, s) => Math.max(best, repsWithin(s, spec.arg?.seconds ?? 60)), 0) }),
  }),
  def<true>({
    kind: 'formMaster',
    area: 'kraft',
    group: 'push',
    levels: ALL,
    weight: 0.9,
    affinity: { push: 1.3, core: 0.6, run: 0.3 },
    offer: (env) => (before(env.history.firstCamera, env.day) ? true : undefined),
    build: (_env, _i, level) => {
      const quality = pick(level, 75, 85, 92);
      return { target: quality, arg: { quality, reps: pick(level, 5, 5, 8) } };
    },
    measure: (env, spec) => {
      const reps = spec.arg?.reps ?? 5;
      const best = env.facts.pushSets.reduce((top, s) => (s.source === 'camera' && countedReps(s) >= reps ? Math.max(top, s.quality ?? 0) : top), 0);
      return { progress: Math.round(best) };
    },
  }),
  def<{ reference: number }>({
    kind: 'beatWeek',
    area: 'kraft',
    group: 'push',
    levels: ALL,
    main: true,
    weight: 1.1,
    affinity: { push: 1.5, core: 0.6, run: 0.2 },
    offer: (env) => {
      let reference = 0;
      for (let k = 1; k <= 8; k++) reference = Math.max(reference, env.history.pushByDay.get(addDays(env.day, -7 * k)) ?? 0);
      return reference >= 10 ? { reference } : undefined;
    },
    build: (env, info, level) => {
      const r = info.reference;
      const target = pick(level, Math.max(5, Math.ceil(r * 0.8)), r + 1, Math.max(r + 2, Math.ceil(r * 1.15)));
      return { target, arg: { weekday: weekday(env.day), reference: r } };
    },
    measure: (env) => ({ progress: env.facts.pushups }),
  }),
  def<FocusId>({
    kind: 'weakSpot',
    area: 'kraft',
    group: 'weak',
    levels: ALL,
    weight: 1,
    affinity: { core: 1.2, body: 2, hiit: 1, push: 0.8, run: 0.4 },
    offer: (env) => weakGroupBefore(env),
    build: (_env, group, level) => ({ target: pick(level, 1, 2, 3), arg: { group } }),
    measure: (env, spec) => {
      const muscles = spec.arg?.group ? focusMuscles(spec.arg.group) : [];
      const count = env.facts.sets.filter((s) => {
        const ex = exercise(s.exerciseId);
        return ex !== undefined && ex.family !== 'mobility' && ex.family !== 'cardio' && ex.muscles.some((m) => muscles.includes(m));
      }).length;
      return { progress: count };
    },
  }),
  def<true>({
    kind: 'recordTry',
    area: 'kraft',
    group: 'push',
    levels: HARD,
    main: true,
    weight: 0.3,
    affinity: { push: 1.8, core: 0.3, run: 0.1 },
    offer: (env) => (env.ctx.max >= 5 ? true : undefined),
    build: (env) => ({ target: env.ctx.max + 1, arg: { reference: env.ctx.max } }),
    measure: (env) => ({ progress: env.facts.bestPush }),
  }),

  // Ausdauer
  def<true>({
    kind: 'moveMinutes',
    area: 'ausdauer',
    group: 'move',
    levels: ALL,
    restLevels: LIGHT,
    main: true,
    weight: 0.8,
    affinity: { run: 2.2, hiit: 1.3, push: 0.8 },
    offer: () => true,
    build: (env, _i, level) => {
      if (env.rest) return { target: pick(level, 10, 15, 15) };
      const base = Math.min(40, Math.max(15, round5(20 * env.f)));
      return { target: pick(level, Math.max(10, round5(base * 0.6)), base, Math.min(60, round5(base * 1.75))) };
    },
    measure: (env) => ({ progress: env.facts.moveMin }),
  }),
  def<{ km: number }>({
    kind: 'wayKm',
    area: 'ausdauer',
    group: 'move',
    levels: ALL,
    restLevels: EASY,
    main: true,
    weight: 1.1,
    affinity: { run: 2.5, hiit: 0.8, push: 0.6 },
    offer: (env) => (before(env.history.firstDistance, env.day) ? { km: typicalCardio(env).km } : undefined),
    build: (env, info, level) => {
      const base = clampTo(info.km, 1, 12);
      const km = env.rest ? Math.min(3, base * 0.7) : base * pick(level, 0.7, 1, 1.4) * env.f;
      return { target: Math.max(1, roundHalf(km)) };
    },
    measure: (env) => ({ progress: env.facts.km }),
  }),
  def<{ minutes: number }>({
    kind: 'longSession',
    area: 'ausdauer',
    group: 'move',
    levels: ALL,
    restLevels: EASY,
    weight: 0.9,
    affinity: { run: 2.2, hiit: 0.7, push: 0.6 },
    offer: (env) => (before(env.history.firstCardio, env.day) ? { minutes: typicalCardio(env).minutes } : undefined),
    build: (env, info, level) => {
      const base = clampTo(info.minutes, 10, 90);
      const minutes = env.rest ? Math.min(30, base * 0.8) : base * pick(level, 0.8, 1, 1.3) * env.f;
      return { target: Math.max(10, round5(minutes)) };
    },
    measure: (env) => ({ progress: env.facts.longestCardioMin }),
  }),

  // Essen
  def<true>({
    kind: 'protein',
    area: 'essen',
    group: 'protein',
    levels: LIGHT,
    restLevels: LIGHT,
    weight: 0.8,
    offer: (env) => (env.ctx.foodEnabled ? true : undefined),
    build: (env, _i, level) => {
      const goal = env.ctx.goals?.proteinG ?? proteinTarget(env.data.profile);
      return { target: level === 'easy' ? Math.max(20, round5(goal * 0.7)) : goal };
    },
    measure: (env) => ({ progress: env.facts.protein }),
  }),
  def<true>({
    kind: 'proteinMeals',
    area: 'essen',
    group: 'protein',
    levels: LIGHT,
    restLevels: LIGHT,
    weight: 1,
    offer: (env) => (env.ctx.foodEnabled ? true : undefined),
    build: (_env, _i, level) => ({ target: pick(level, 2, 3, 3), arg: { portion: 15 } }),
    measure: (env, spec) => ({ progress: env.facts.mealProtein.filter((p) => p >= (spec.arg?.portion ?? 15)).length }),
  }),
  def<true>({
    kind: 'logMeals',
    area: 'essen',
    group: 'logs',
    levels: LIGHT,
    restLevels: LIGHT,
    weight: 0.6,
    offer: (env) => (env.ctx.foodEnabled ? true : undefined),
    build: (_env, _i, level) => ({ target: pick(level, 2, 3, 3) }),
    measure: (env) => ({ progress: env.facts.meals }),
  }),

  // Wasser
  def<true>({
    kind: 'water',
    area: 'wasser',
    group: 'water',
    levels: LIGHT,
    restLevels: LIGHT,
    weight: 0.8,
    offer: () => true,
    build: (env, _i, level) => {
      const goal = env.ctx.goals?.waterMl ?? env.data.profile.waterGoalMl;
      return { target: level === 'easy' ? Math.max(500, Math.round((goal * 0.7) / 100) * 100) : goal };
    },
    measure: (env) => ({ progress: env.facts.waterMl }),
  }),
  def<true>({
    kind: 'waterSeries',
    area: 'wasser',
    group: 'water',
    levels: ALL,
    restLevels: ALL,
    weight: 1,
    offer: () => true,
    build: (_env, _i, level) => ({ target: pick(level, 4, 6, 8), arg: { portion: 150 } }),
    measure: (env, spec) => ({ progress: env.facts.drinks.filter((ml) => ml >= (spec.arg?.portion ?? 150)).length }),
  }),

  // Entdecken
  def<true>({
    kind: 'newExercise',
    area: 'entdecken',
    group: 'new',
    levels: ALL,
    restLevels: EASY,
    main: true,
    weight: 0.9,
    affinity: { body: 1.3, hiit: 1.1 },
    offer: (env) => (newExerciseCandidates(env, env.rest).length ? true : undefined),
    build: (env, _i, level) => {
      const count = newExerciseCandidates(env, env.rest).length;
      return { target: Math.min(pick(level, 1, 1, 2), count), arg: { exercise: suggestExercise(env, env.rest) } };
    },
    measure: (env, spec) => {
      const first = env.history.firstExercise;
      const fresh = new Set<string>();
      for (const s of env.facts.sets) {
        if (first.get(s.exerciseId) !== env.day) continue;
        const mobility = exercise(s.exerciseId)?.family === 'mobility';
        // A rest day asks for a stretch, a harder level asks for real exercises, the easy level takes both.
        if (env.rest ? mobility : spec.level === 'easy' || !mobility) fresh.add(s.exerciseId);
      }
      return { progress: fresh.size };
    },
  }),
  def<true>({
    kind: 'doubleDay',
    area: 'entdecken',
    group: 'double',
    levels: ALL,
    main: true,
    weight: 0.9,
    affinity: { run: 1.5, hiit: 1.3, body: 1.3, push: 0.7, core: 0.9 },
    offer: (env) => (before(env.history.firstCardio, env.day) ? true : undefined),
    build: (_env, _i, level) => ({ target: 2, arg: { sets: pick(level, 1, 2, 4), minutes: pick(level, 5, 10, 20) } }),
    measure: (env, spec) => {
      const sets = spec.arg?.sets ?? 1;
      const minutes = spec.arg?.minutes ?? 5;
      const parts: QuestPart[] = [
        { key: 'strength', progress: Math.min(sets, env.facts.strengthSets), target: sets, done: env.facts.strengthSets >= sets },
        { key: 'cardio', progress: Math.min(minutes, Math.floor(env.facts.cardioMin)), target: minutes, done: env.facts.cardioMin >= minutes },
      ];
      return { progress: parts.filter((p) => p.done).length, parts };
    },
  }),
  def<true>({
    kind: 'stretch',
    area: 'entdecken',
    group: 'stretch',
    levels: ALL,
    restLevels: LIGHT,
    main: true,
    weight: 0.9,
    affinity: { rest: 1.5, mobility: 2 },
    offer: () => true,
    build: (env, _i, level) => ({ target: Math.round((pick(level, 180, 300, 480) * clampTo(env.f, 0.8, 1.3)) / 30) * 30 }),
    measure: (env) => ({ progress: env.facts.mobilitySec }),
  }),
  def<true>({
    kind: 'mobility',
    area: 'entdecken',
    group: 'stretch',
    levels: EASY,
    restLevels: EASY,
    weight: 0.6,
    affinity: { rest: 1.6, mobility: 2 },
    offer: () => true,
    build: () => ({ target: 1 }),
    measure: (env) => ({ progress: env.facts.checkin || env.facts.mobilitySec > 0 ? 1 : 0 }),
  }),
  def<true>({
    kind: 'varietyDay',
    area: 'entdecken',
    group: 'variety',
    levels: ALL,
    main: true,
    weight: 0.8,
    affinity: { body: 1.6, hiit: 1.3, push: 0.8 },
    offer: () => true,
    build: (_env, _i, level) => ({ target: pick(level, 2, 3, 4) }),
    measure: (env) => ({ progress: env.facts.families.size }),
  }),
  def<true>({
    kind: 'weigh',
    area: 'entdecken',
    group: 'body',
    levels: EASY,
    restLevels: EASY,
    weight: 0.35,
    // Not for under 18s, and only when the last weighing is a week old: a number on the scale is no daily task.
    offer: (env) => {
      if (env.minor) return undefined;
      for (let i = 1; i <= 7; i++) if (env.index.get(addDays(env.day, -i))?.body.some((b) => b.weightKg)) return undefined;
      return true;
    },
    build: () => ({ target: 1 }),
    measure: (env) => ({ progress: env.facts.weighed ? 1 : 0 }),
  }),
  def<true>({
    kind: 'earlyBird',
    area: 'entdecken',
    group: 'early',
    levels: EASY,
    restLevels: EASY,
    weight: 0.8,
    // Weekends only: on school days nobody gets up for a quest.
    offer: (env) => (weekday(env.day) >= 5 ? true : undefined),
    build: () => ({ target: 1, arg: { hour: 11 } }),
    measure: (env, spec) => ({ progress: env.facts.firstMinute !== undefined && env.facts.firstMinute < (spec.arg?.hour ?? 11) * 60 ? 1 : 0 }),
  }),
];

export const poolEntry = (kind: QuestKind): QuestDef | undefined => POOL.find((d) => d.kind === kind);
