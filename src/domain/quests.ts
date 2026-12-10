/** Daily quests and the weekly challenge (chapter 9.4). Chosen deterministically from the date. */
import type { AppData, DayKey, DayPlanType } from './types';
import { ALL_PUSHUPS, PLANKS } from './exercises';
import { addDays, weekStart } from './dates';
import { proteinTarget } from './nutrition';
import { hashString, seededRandom } from './util';

export type QuestId =
  | 'pushTotal'
  | 'pushLight'
  | 'plankTotal'
  | 'moveMinutes'
  | 'protein'
  | 'water'
  | 'logMeals'
  | 'mobility'
  | 'quality'
  | 'weigh';

export interface Quest {
  id: QuestId;
  target: number;
  progress: number;
  done: boolean;
}

export interface QuestContext {
  max: number;
  dayType: DayPlanType;
  foodEnabled: boolean;
  /** Goals of that day from domain/goals.ts. Without them the profile values and factor 1 apply. */
  goals?: { proteinG: number; waterMl: number; questFactor: number };
}

export interface DayValues {
  pushups: number;
  plankSec: number;
  moveMin: number;
  protein: number;
  water: number;
  meals: number;
  mobility: number;
  quality: number;
  weigh: number;
}

export interface DayBucket {
  sets: AppData['sets'];
  sessions: AppData['sessions'];
  cardio: AppData['cardio'];
  food: AppData['food'];
  water: AppData['water'];
  checkins: AppData['checkins'];
  body: AppData['body'];
}

export type DayIndex = Map<DayKey, DayBucket>;

const emptyBucket = (): DayBucket => ({ sets: [], sessions: [], cardio: [], food: [], water: [], checkins: [], body: [] });
const EMPTY: DayBucket = emptyBucket();

/** Groups all entries by day once, so looking at many days stays fast. */
export function indexByDay(data: AppData): DayIndex {
  const index: DayIndex = new Map();
  const bucket = (day: DayKey) => {
    let b = index.get(day);
    if (!b) {
      b = emptyBucket();
      index.set(day, b);
    }
    return b;
  };
  for (const s of data.sets) bucket(s.day).sets.push(s);
  for (const w of data.sessions) bucket(w.day).sessions.push(w);
  for (const c of data.cardio) bucket(c.day).cardio.push(c);
  for (const f of data.food) bucket(f.day).food.push(f);
  for (const w of data.water) bucket(w.day).water.push(w);
  for (const c of data.checkins) bucket(c.day).checkins.push(c);
  for (const b of data.body) bucket(b.day).body.push(b);
  return index;
}

export function dayValues(index: DayIndex, day: DayKey, implausible: ReadonlySet<string>): DayValues {
  const data = index.get(day) ?? EMPTY;
  let pushups = 0;
  let plankSec = 0;
  let quality = 0;
  for (const s of data.sets) {
    if (implausible.has(s.id)) continue;
    if (ALL_PUSHUPS.has(s.exerciseId)) {
      pushups += s.reps ?? 0;
      if (s.source === 'camera' && (s.quality ?? 0) >= 80 && (s.validReps ?? 0) >= 5) quality++;
    }
    if (PLANKS.has(s.exerciseId)) plankSec += s.seconds ?? 0;
  }
  let seconds = 0;
  for (const w of data.sessions) seconds += w.activeSeconds;
  for (const c of data.cardio) seconds += c.movingSeconds;
  let protein = 0;
  const meals = new Set<string>();
  for (const f of data.food) {
    protein += (f.snapshot.protein * f.grams) / 100;
    meals.add(f.meal);
  }
  let water = 0;
  for (const w of data.water) water += w.ml;
  const mobility = data.checkins.length || data.sessions.some((w) => w.templateId === 'mobility') ? 1 : 0;
  const weigh = data.body.some((b) => b.weightKg) ? 1 : 0;
  return { pushups, plankSec, moveMin: seconds / 60, protein, water, meals: meals.size, mobility, quality, weigh };
}

const VALUE_OF: Record<QuestId, keyof DayValues> = {
  pushTotal: 'pushups',
  pushLight: 'pushups',
  plankTotal: 'plankSec',
  moveMinutes: 'moveMin',
  protein: 'protein',
  water: 'water',
  logMeals: 'meals',
  mobility: 'mobility',
  quality: 'quality',
  weigh: 'weigh',
};

/** How far a quest is with the values of a day. */
export const questProgress = (id: QuestId, values: DayValues) => values[VALUE_OF[id]];

export function targetFor(id: QuestId, ctx: QuestContext, data: AppData): number {
  const m = Math.max(3, ctx.max);
  // Grows and shrinks a little with how the quests went in the weeks before.
  const f = ctx.goals?.questFactor ?? 1;
  const round5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);
  switch (id) {
    case 'pushTotal':
      return round5(Math.min(200, m * 2.5 * f));
    case 'pushLight':
      return round5(Math.min(40, m * 0.8 * f));
    case 'plankTotal':
      return Math.round(((m < 15 ? 60 : m < 40 ? 120 : 180) * f) / 10) * 10;
    case 'moveMinutes':
      return ctx.dayType === 'rest' || ctx.dayType === 'mobility' ? 10 : Math.min(40, Math.max(15, round5(20 * f)));
    case 'protein':
      return ctx.goals?.proteinG ?? proteinTarget(data.profile);
    case 'water':
      return ctx.goals?.waterMl ?? data.profile.waterGoalMl;
    case 'logMeals':
      return 3;
    default:
      return 1;
  }
}

/** Three quests per day. Rest days never ask for heavy push-up volume. */
export function dailyQuestIds(day: DayKey, ctx: QuestContext): QuestId[] {
  const rest = ctx.dayType === 'rest' || ctx.dayType === 'mobility';
  const training: QuestId[] = rest ? ['mobility', 'pushLight', 'moveMinutes'] : ['pushTotal', 'plankTotal', 'moveMinutes', 'quality'];
  const care: QuestId[] = ctx.foodEnabled ? ['protein', 'water', 'logMeals', 'weigh'] : ['water', 'weigh', 'mobility'];
  const rand = seededRandom(hashString(day));
  const take = (pool: QuestId[], used: Set<QuestId>): QuestId => {
    const free = pool.filter((q) => !used.has(q));
    const id = free[Math.floor(rand() * free.length)] ?? 'water';
    used.add(id);
    return id;
  };
  const used = new Set<QuestId>();
  return [take(training, used), take(care, used), take([...training, ...care], used)];
}

export function dailyQuests(
  data: AppData,
  index: DayIndex,
  day: DayKey,
  ctx: QuestContext,
  implausible: ReadonlySet<string>,
): Quest[] {
  const values = dayValues(index, day, implausible);
  return dailyQuestIds(day, ctx).map((id) => {
    const target = targetFor(id, ctx, data);
    const progress = values[VALUE_OF[id]];
    return { id, target, progress, done: progress >= target };
  });
}

export type ChallengeId = 'weekPushups' | 'weekKm' | 'weekDays' | 'weekMinutes' | 'weekPlank';

export interface Challenge {
  id: ChallengeId;
  target: number;
  progress: number;
  done: boolean;
}

export function weeklyChallenge(
  data: AppData,
  index: DayIndex,
  day: DayKey,
  max: number,
  implausible: ReadonlySet<string>,
  firstRunDay?: DayKey,
): Challenge {
  const monday = weekStart(day);
  const hasRun = firstRunDay !== undefined && firstRunDay < monday;
  const ids: ChallengeId[] = hasRun
    ? ['weekPushups', 'weekDays', 'weekKm', 'weekMinutes', 'weekPlank']
    : ['weekPushups', 'weekDays', 'weekMinutes', 'weekPlank'];
  const id = ids[Math.floor(seededRandom(hashString(monday))() * ids.length)]!;
  const planned = Math.max(2, Math.min(5, data.profile.trainingDays.length));

  let progress = 0;
  let trainedDays = 0;
  for (let i = 0; i < 7; i++) {
    const bucket = index.get(addDays(monday, i));
    if (!bucket) continue;
    if (bucket.sets.length || bucket.sessions.length || bucket.cardio.length) trainedDays++;
    for (const s of bucket.sets) {
      if (implausible.has(s.id)) continue;
      if (id === 'weekPushups' && ALL_PUSHUPS.has(s.exerciseId)) progress += s.reps ?? 0;
      if (id === 'weekPlank' && PLANKS.has(s.exerciseId)) progress += s.seconds ?? 0;
    }
    if (id === 'weekMinutes') for (const w of bucket.sessions) progress += w.activeSeconds / 60;
    for (const c of bucket.cardio) {
      if (id === 'weekKm') progress += (c.distanceM ?? 0) / 1000;
      if (id === 'weekMinutes') progress += c.movingSeconds / 60;
    }
  }

  let target: number;
  if (id === 'weekPushups') target = Math.max(30, Math.round((Math.max(5, max) * 6) / 10) * 10);
  else if (id === 'weekKm') target = 8;
  else if (id === 'weekDays') {
    target = planned;
    progress = trainedDays;
  } else if (id === 'weekMinutes') target = planned * 25;
  else target = 300;

  return { id, target, progress, done: progress >= target };
}

export const firstRunDay = (data: AppData): DayKey | undefined =>
  data.cardio.reduce<DayKey | undefined>((first, c) => (c.kind === 'run' && (!first || c.day < first) ? c.day : first), undefined);
