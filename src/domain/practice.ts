/** Sensible sets, amounts and pauses for doing a single exercise straight from the exercise school. */
import { ALL_PUSHUPS, PLANKS, exercise } from './exercises';
import { plankTarget } from './workouts';

export interface PracticePlan {
  sets: number;
  /** Repetitions (per side for one-sided exercises) or seconds. */
  amount: number;
  /** Pause between sets in seconds. */
  rest: number;
  measure: 'reps' | 'seconds';
}

export type PracticeLevel = 1 | 2 | 3;

export interface PracticeContext {
  longestPlankSec?: number;
  maxPushups?: number;
}

const byLevel = (level: PracticeLevel, values: [number, number, number]) => values[level - 1]!;

/** Level of a person for an exercise family, from what they have already shown. */
export function practiceLevel(family: string, coreLevel: PracticeLevel, maxPushups: number): PracticeLevel {
  const push: PracticeLevel = maxPushups >= 30 ? 3 : maxPushups >= 10 ? 2 : 1;
  if (family === 'push') return push;
  if (family === 'core') return coreLevel;
  return Math.round((push + coreLevel) / 2) as PracticeLevel;
}

export function practiceDefaults(id: string, level: PracticeLevel, ctx: PracticeContext = {}): PracticePlan {
  const ex = exercise(id);
  const measure = ex?.measure ?? 'reps';
  const sets = byLevel(level, [2, 3, 3]);

  if (measure === 'seconds') {
    if (id === 'plank' || id === 'plank_knee') {
      return { sets, amount: Math.max(byLevel(level, [20, 40, 60]), ctx.longestPlankSec ? plankTarget(level, ctx.longestPlankSec) : 0), rest: 40, measure };
    }
    // Hanging from the bar tires the grip long before anything else.
    if (id === 'dead_hang') return { sets, amount: byLevel(level, [10, 20, 30]), rest: byLevel(level, [60, 45, 45]), measure };
    if (PLANKS.has(id) || id === 'wall_sit') return { sets, amount: byLevel(level, [20, 35, 50]), rest: byLevel(level, [45, 40, 30]), measure };
    if (ex?.family === 'mobility') return { sets: 1, amount: byLevel(level, [30, 40, 50]), rest: 10, measure };
    // Runs, bike and rower are one long stretch; jumps and sprints come in short rounds.
    if (ex?.muscles.length === 1 || ex?.needs?.length) return { sets: 1, amount: byLevel(level, [300, 600, 900]), rest: 30, measure };
    return { sets, amount: byLevel(level, [25, 35, 45]), rest: byLevel(level, [40, 30, 25]), measure };
  }

  const rest = byLevel(level, [60, 45, 40]);
  if (ALL_PUSHUPS.has(id)) {
    const fromMax = ctx.maxPushups ? Math.round(ctx.maxPushups * 0.5) : 0;
    const easy = id === 'pushup_wall' || id === 'pushup_incline' || id === 'pushup_knee';
    const base = byLevel(level, easy ? [8, 12, 16] : [5, 10, 15]);
    return { sets, amount: easy || !fromMax ? base : Math.min(30, Math.max(3, fromMax)), rest: byLevel(level, [75, 60, 60]), measure };
  }
  // Pull-ups, dips at the bar and jumps are hard: few clean ones.
  const hard = (ex?.met ?? 0) >= 8 || id === 'squat_pistol_assist' || id === 'ab_wheel';
  // Lowering slowly is the hardest part of a pull-up: very few.
  if (id === 'pullup_negative') return { sets, amount: byLevel(level, [2, 3, 5]), rest: 75, measure };
  if (hard) return { sets, amount: byLevel(level, [4, 7, 10]), rest: byLevel(level, [75, 60, 60]), measure };
  if (ex?.perSide) return { sets, amount: byLevel(level, [6, 10, 12]), rest, measure };
  if (ex?.family === 'core') return { sets, amount: byLevel(level, [10, 15, 20]), rest, measure };
  return { sets, amount: byLevel(level, [10, 14, 18]), rest, measure };
}
