/**
 * What the quests of a day may know about the days before it. A quest must not change while the day goes on, so everything
 * that decides which quests are offered or how big they are comes from days strictly before it (see `before`).
 * Built once per day index and kept as long as the index lives.
 */
import type { DayKey } from './types';
import { ALL_PUSHUPS, PLANKS } from './exercises';
import { countedReps } from './stats';
import type { DayIndex } from './quest-data';

export interface QuestHistory {
  /** Day of the first plausible set of each exercise. */
  firstExercise: Map<string, DayKey>;
  /** Counted push-up repetitions of each day. */
  pushByDay: Map<DayKey, number>;
  /** First day with a camera set that carries the times of its repetitions (needed for the tempo quest). */
  firstTimedCamera?: DayKey;
  /** First day with any camera set. */
  firstCamera?: DayKey;
  /** First endurance entry with a distance, and the first without. */
  firstDistance?: DayKey;
  firstCardio?: DayKey;
  /** Days with a plank and the longest single plank up to and including that day. */
  plankDays: DayKey[];
  plankBest: number[];
}

const earlier = (a: DayKey | undefined, b: DayKey) => (a === undefined || b < a ? b : a);

export function buildHistory(index: DayIndex, implausible: ReadonlySet<string>): QuestHistory {
  const history: QuestHistory = { firstExercise: new Map(), pushByDay: new Map(), plankDays: [], plankBest: [] };
  const plank: [DayKey, number][] = [];
  for (const [day, bucket] of index) {
    let bestPlank = 0;
    for (const s of bucket.sets) {
      if (implausible.has(s.id)) continue;
      const done = (s.reps ?? 0) > 0 || (s.seconds ?? 0) > 0;
      if (!done) continue;
      const first = history.firstExercise.get(s.exerciseId);
      if (first === undefined || day < first) history.firstExercise.set(s.exerciseId, day);
      if (ALL_PUSHUPS.has(s.exerciseId)) history.pushByDay.set(day, (history.pushByDay.get(day) ?? 0) + countedReps(s));
      if (PLANKS.has(s.exerciseId)) bestPlank = Math.max(bestPlank, s.seconds ?? 0);
      if (s.source === 'camera') {
        history.firstCamera = earlier(history.firstCamera, day);
        if ((s.repTimes?.length ?? 0) >= 3) history.firstTimedCamera = earlier(history.firstTimedCamera, day);
      }
    }
    if (bestPlank > 0) plank.push([day, bestPlank]);
    for (const c of bucket.cardio) {
      history.firstCardio = earlier(history.firstCardio, day);
      if ((c.distanceM ?? 0) > 0) history.firstDistance = earlier(history.firstDistance, day);
    }
  }
  plank.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  let running = 0;
  for (const [day, best] of plank) {
    running = Math.max(running, best);
    history.plankDays.push(day);
    history.plankBest.push(running);
  }
  return history;
}

const cache = new WeakMap<DayIndex, { implausible: ReadonlySet<string>; history: QuestHistory }>();

/** The history of an index. The same index asked with another set of typos is built again. */
export function historyFor(index: DayIndex, implausible: ReadonlySet<string>): QuestHistory {
  const hit = cache.get(index);
  if (hit && (hit.implausible === implausible || (hit.implausible.size === implausible.size && [...implausible].every((id) => hit.implausible.has(id))))) return hit.history;
  const history = buildHistory(index, implausible);
  cache.set(index, { implausible, history });
  return history;
}

/** Whether `first` lies strictly before `day`. */
export const before = (first: DayKey | undefined, day: DayKey): boolean => first !== undefined && first < day;

/** The longest single plank (seconds) held on a day before `day`. */
export function plankBefore(history: QuestHistory, day: DayKey): number {
  let lo = 0;
  let hi = history.plankDays.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (history.plankDays[mid]! < day) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 ? history.plankBest[lo - 1]! : 0;
}
