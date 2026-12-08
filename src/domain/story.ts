/** Playful totals for the "Stahl-Bilanz": how much was pushed and how high. All values are estimates. */
import type { SetLog } from './types';
import { ALL_PUSHUPS } from './exercises';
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
