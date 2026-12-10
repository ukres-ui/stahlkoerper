/** Playful totals for the "Stahl-Bilanz": how much was pushed and how high. All values are estimates. */
import type { DayKey, SetLog } from './types';
import { ALL_PUSHUPS, exercise, type Muscle } from './exercises';
import { countedReps } from './stats';

/**
 * Share of the body weight the arms move per repetition. Rounded from force plate measurements
 * (Ebben et al. 2011); wall push-ups are estimated.
 */
const LOAD: Record<string, number> = {
  pushup_wall: 0.2,
  pushup_incline: 0.5,
  pushup_knee: 0.49,
  pushup_std: 0.64,
  pushup_wide: 0.64,
  pushup_diamond: 0.64,
  pushup_decline: 0.74,
  pushup_archer: 0.74,
  pushup_pseudo: 0.74,
};

/** Rough distance the upper body travels per repetition. */
export const REP_HEIGHT_M = 0.3;

export const MARATHON_KM = 42.195;

export function pushedKg(sets: SetLog[], weightKg: number, skip: ReadonlySet<string>): number {
  let total = 0;
  for (const s of sets) {
    if (!ALL_PUSHUPS.has(s.exerciseId) || skip.has(s.id)) continue;
    total += countedReps(s) * weightKg * (LOAD[s.exerciseId] ?? 0.64);
  }
  return Math.round(total);
}

/** Things to compare a mass with, in kilograms, smallest first. */
export const MASSES = [
  { id: 'cat', size: 4 },
  { id: 'dog', size: 35 },
  { id: 'piano', size: 250 },
  { id: 'horse', size: 500 },
  { id: 'car', size: 1100 },
  { id: 'elephant', size: 5000 },
  { id: 'bus', size: 12_000 },
  { id: 'loco', size: 80_000 },
  { id: 'whale', size: 150_000 },
] as const;

/** Things to compare a height with, in metres, smallest first. */
export const HEIGHTS = [
  { id: 'giraffe', size: 5 },
  { id: 'house', size: 10 },
  { id: 'dom', size: 157 },
  { id: 'tower', size: 368 },
  { id: 'zugspitze', size: 2962 },
  { id: 'everest', size: 8849 },
] as const;

/** The largest thing that fits at least once into the value, and how often it fits. */
export function biggestFit<T extends { id: string; size: number }>(value: number, things: readonly T[]): { id: T['id']; times: number } | undefined {
  let found: { id: T['id']; times: number } | undefined;
  for (const thing of things) if (value >= thing.size) found = { id: thing.id, times: value / thing.size };
  return found;
}

/** The first thing the value has not reached yet (the list is sorted by size). */
export const nextThing = <T extends { size: number }>(value: number, things: readonly T[]): T | undefined => things.find((t) => t.size > value);

/** The same rule as the muscle map on the progress page: every set counts once for each muscle it works. */
export function muscleSets(sets: readonly SetLog[]): Partial<Record<Muscle, number>> {
  const out: Partial<Record<Muscle, number>> = {};
  for (const s of sets) for (const m of exercise(s.exerciseId)?.muscles ?? []) out[m] = (out[m] ?? 0) + 1;
  return out;
}

/** The exercise with the most sets (a set counts as in the reports: with repetitions or seconds). */
export function favouriteExercise(sets: readonly SetLog[]): { id: string; sets: number } | undefined {
  const count = new Map<string, number>();
  for (const s of sets) {
    if (!exercise(s.exerciseId) || !((s.reps ?? 0) > 0 || (s.seconds ?? 0) > 0)) continue;
    count.set(s.exerciseId, (count.get(s.exerciseId) ?? 0) + 1);
  }
  let best: { id: string; sets: number } | undefined;
  for (const [id, n] of count) if (!best || n > best.sets) best = { id, sets: n };
  return best;
}

/** The last days with push-ups for a small bar chart, oldest first. The best day is always among them. */
export function barDays(pushByDay: ReadonlyMap<DayKey, number>, bestDay: DayKey | undefined, count = 12): [DayKey, number][] {
  const all = [...pushByDay].filter(([, n]) => n > 0).sort(([a], [b]) => (a < b ? -1 : 1));
  const last = all.slice(-count);
  if (bestDay && !last.some(([day]) => day === bestDay)) {
    const best = all.find(([day]) => day === bestDay);
    if (best) last.splice(0, 1, best);
  }
  return last;
}

/** Steps of the plank comparisons in seconds. */
const PLANK_STEPS = [0, 30, 60, 120, 200, 360, 600] as const;
export const plankStep = (seconds: number): number => PLANK_STEPS.reduce<number>((found, step) => (seconds >= step ? step : found), 0);
