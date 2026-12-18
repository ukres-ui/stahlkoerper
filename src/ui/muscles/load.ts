/** What each muscle did in the last 7 days, from the saved sets and the exercise catalogue. */
import { addDays } from '../../domain/dates';
import { exercise, MUSCLES, type ExerciseId, type Muscle } from '../../domain/exercises';
import type { CardioLog, DayKey, SetLog } from '../../domain/types';

export type Level = 0 | 1 | 2 | 3 | 4;

/** Muscles that have a region on the body; endurance has none. */
export const MAPPED: readonly Muscle[] = MUSCLES.filter((m) => m !== 'cardio');

export interface Work {
  sets: number;
  reps: number;
  seconds: number;
}

export interface MuscleLoad extends Work {
  /** 0 to 4 by the sets of the last 7 days (0: none). */
  level: Level;
  /** Last day this muscle was trained at all (any time before or on today); unset: never. */
  last?: DayKey;
  byExercise: Map<ExerciseId, number>;
}

/**
 * What the colour of a muscle says. -1: never trained (a calm neutral grey), 0: trained before but not in the
 * last 7 days (cold, blue), 1 to 4: the sets of the last 7 days (light blue, yellow, orange, red).
 */
export type Heat = -1 | Level;
export const NEVER = -1;

export const levelOf = (sets: number): Level => (sets <= 0 ? 0 : sets < 4 ? 1 : sets < 8 ? 2 : sets < 12 ? 3 : 4);

/** The heat of one muscle: an untouched muscle is "never", not "cold", so the two stay apart on the map. */
export const heatOf = (load: Pick<MuscleLoad, 'level' | 'last'>): Heat => (load.level === 0 && !load.last ? NEVER : load.level);

export function muscleLoad(sets: readonly SetLog[], implausible: ReadonlySet<string>, today: DayKey): Record<Muscle, MuscleLoad> {
  const from = addDays(today, -6);
  const load = Object.fromEntries(MUSCLES.map((m) => [m, { sets: 0, reps: 0, seconds: 0, level: 0, byExercise: new Map() }])) as unknown as Record<Muscle, MuscleLoad>;
  for (const s of sets) {
    if (s.day > today || implausible.has(s.id)) continue;
    const ex = exercise(s.exerciseId);
    // Stretching loosens a muscle, it does not train it.
    if (!ex || ex.family === 'mobility') continue;
    const recent = s.day >= from;
    for (const m of ex.muscles) {
      const entry = load[m];
      if (s.day > (entry.last ?? '')) entry.last = s.day;
      if (!recent) continue;
      entry.sets += 1;
      entry.reps += s.reps ?? 0;
      entry.seconds += s.seconds ?? 0;
      entry.byExercise.set(ex.id, (entry.byExercise.get(ex.id) ?? 0) + 1);
    }
  }
  for (const m of MUSCLES) load[m].level = levelOf(load[m].sets);
  return load;
}

export function cardioMinutes(cardio: readonly CardioLog[], today: DayKey): number {
  const from = addDays(today, -6);
  let seconds = 0;
  for (const c of cardio) if (c.day >= from && c.day <= today) seconds += c.movingSeconds;
  return seconds / 60;
}
