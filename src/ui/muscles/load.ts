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
  level: Level;
  byExercise: Map<ExerciseId, number>;
}

export const levelOf = (sets: number): Level => (sets <= 0 ? 0 : sets < 4 ? 1 : sets < 8 ? 2 : sets < 12 ? 3 : 4);

export function muscleLoad(sets: readonly SetLog[], implausible: ReadonlySet<string>, today: DayKey): Record<Muscle, MuscleLoad> {
  const from = addDays(today, -6);
  const load = Object.fromEntries(MUSCLES.map((m) => [m, { sets: 0, reps: 0, seconds: 0, level: 0, byExercise: new Map() }])) as unknown as Record<Muscle, MuscleLoad>;
  for (const s of sets) {
    if (s.day < from || s.day > today || implausible.has(s.id)) continue;
    const ex = exercise(s.exerciseId);
    // Stretching loosens a muscle, it does not train it.
    if (!ex || ex.family === 'mobility') continue;
    for (const m of ex.muscles) {
      const entry = load[m];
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
