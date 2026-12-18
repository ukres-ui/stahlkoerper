/**
 * Daily quests and the weekly challenge (chapter 9.4). Chosen deterministically from the date.
 *
 * Two generations live side by side. Days before QUESTS_SINCE keep the three quests of the first version (so the XP earned
 * then never changes), from that day on the board of quest-board.ts applies: a main quest and three or four to choose from,
 * at three levels, in five areas. Both are rebuilt from the logs, nothing about them is stored.
 */
import type { AppData, DayKey } from './types';
import { weekStart, addDays } from './dates';
import { ALL_PUSHUPS, PLANKS } from './exercises';
import { proteinTarget } from './nutrition';
import { hashString, seededRandom } from './util';
import { QUESTS_SINCE, dayValues, indexByDay, type DayIndex, type DayValues, type Quest, type QuestContext, type QuestId } from './quest-data';
import { dailyBoard } from './quest-board';

export { QUESTS_SINCE, dayValues, indexByDay };
export type { DayBucket, DayIndex, DayValues, Quest, QuestContext, QuestId } from './quest-data';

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

/** The three quests of the first version. */
function legacyQuests(data: AppData, index: DayIndex, day: DayKey, ctx: QuestContext, implausible: ReadonlySet<string>): Quest[] {
  const values = dayValues(index, day, implausible);
  return dailyQuestIds(day, ctx).map((id) => {
    const target = targetFor(id, ctx, data);
    const progress = values[VALUE_OF[id]];
    return { id, target, progress, done: progress >= target };
  });
}

/** The quests of a day: the old three before QUESTS_SINCE, the board of the second version from then on. */
export function dailyQuests(data: AppData, index: DayIndex, day: DayKey, ctx: QuestContext, implausible: ReadonlySet<string>): Quest[] {
  return day < QUESTS_SINCE ? legacyQuests(data, index, day, ctx, implausible) : dailyBoard(data, index, day, ctx, implausible);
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
