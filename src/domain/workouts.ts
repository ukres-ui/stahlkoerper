/** Core, full body, interval, warm-up and mobility sessions (chapter 5.6). */
import type { DayPlanType, Equipment } from './types';
import type { PushPlan } from './plan';
import type { ExerciseId } from './exercises';
import { exercise, isAvailable } from './exercises';
import type { LoadStep } from './progression';
import { DEFAULT_WEIGHT_KG, metKcal } from './energy';
import { seededRandom } from './util';

export interface WorkoutStep {
  exerciseId: ExerciseId;
  /** Target repetitions; omitted for timed steps and open sets. */
  reps?: number;
  /** Duration of a timed step. */
  seconds?: number;
  /** As many clean repetitions as possible (reps then is the minimum). */
  amrap?: boolean;
  /** Pause after the step in seconds. */
  restAfter: number;
  round?: number;
  rounds?: number;
  side?: 'left' | 'right';
  phase: 'warmup' | 'main' | 'stretch';
  /** Index in the push-up plan. */
  planIndex?: number;
  tempoDown?: number;
  /** Suggested dumbbell weight. */
  load?: LoadStep;
}

export interface Workout {
  templateId: string;
  kind: 'push' | 'core' | 'body' | 'hiit' | 'mobility' | 'warmup' | 'stretch';
  steps: WorkoutStep[];
  level?: number;
}

export const timed = (exerciseId: ExerciseId, seconds: number, restAfter: number, phase: WorkoutStep['phase'] = 'main'): WorkoutStep => ({
  exerciseId,
  seconds,
  restAfter,
  phase,
});
export const counted = (exerciseId: ExerciseId, reps: number, restAfter: number): WorkoutStep => ({ exerciseId, reps, restAfter, phase: 'main' });

export function warmup(): WorkoutStep[] {
  return [
    timed('jumping_jack', 45, 10, 'warmup'),
    timed('mob_arm_circles', 30, 5, 'warmup'),
    timed('mob_wrists', 40, 5, 'warmup'),
    timed('mob_hip_circles', 30, 5, 'warmup'),
    timed('mob_catcow', 30, 10, 'warmup'),
  ];
}

export function stretching(): WorkoutStep[] {
  return [
    timed('mob_chest', 45, 5, 'stretch'),
    timed('mob_child', 45, 5, 'stretch'),
    timed('mob_cobra', 30, 5, 'stretch'),
    timed('mob_hamstring', 45, 0, 'stretch'),
  ];
}

/** Eight minute mobility routine for rest days. */
export function mobility(): Workout {
  const ids: ExerciseId[] = [
    'mob_arm_circles',
    'mob_wrists',
    'mob_catcow',
    'mob_hip_circles',
    'mob_lunge_rotation',
    'mob_chest',
    'mob_child',
    'mob_cobra',
    'mob_hamstring',
    'mob_quad',
  ];
  return { templateId: 'mobility', kind: 'mobility', steps: ids.map((id) => timed(id, 40, 8)) };
}

/** Core level from the longest plank (chapter 5.6). */
export function coreLevelFor(longestPlankSec: number): 1 | 2 | 3 {
  if (longestPlankSec >= 120) return 3;
  if (longestPlankSec >= 60) return 2;
  return 1;
}

/** Plank target grows from 30 seconds towards three minutes. */
export function plankTarget(level: 1 | 2 | 3, longestPlankSec: number): number {
  const floor = level === 1 ? 30 : level === 2 ? 50 : 90;
  const next = longestPlankSec > 0 ? Math.round((longestPlankSec * 0.75) / 5) * 5 : floor;
  return Math.min(180, Math.max(floor, next));
}

export interface Choice {
  exerciseId: ExerciseId;
  amount: number;
}

const pick = (options: Choice[], equipment: readonly Equipment[]) =>
  options.find((o) => {
    const ex = exercise(o.exerciseId);
    return ex && isAvailable(ex, equipment);
  }) ?? options[options.length - 1]!;

export function step(choice: Choice, restAfter: number): WorkoutStep {
  return exercise(choice.exerciseId)?.measure === 'seconds'
    ? timed(choice.exerciseId, choice.amount, restAfter)
    : counted(choice.exerciseId, choice.amount, restAfter);
}

export function withSides(steps: WorkoutStep[]): WorkoutStep[] {
  return steps.flatMap((s): WorkoutStep[] =>
    s.seconds && exercise(s.exerciseId)?.perSide
      ? [
          { ...s, side: 'left', restAfter: 5 },
          { ...s, side: 'right' },
        ]
      : [s],
  );
}

export function rounds(steps: WorkoutStep[], count: number, restBetween: number): WorkoutStep[] {
  const all: WorkoutStep[] = [];
  for (let round = 1; round <= count; round++) {
    steps.forEach((s, i) => {
      const last = i === steps.length - 1;
      all.push({ ...s, round, rounds: count, restAfter: last && round < count ? restBetween : s.restAfter });
    });
  }
  const end = all[all.length - 1];
  if (end) end.restAfter = 0;
  return all;
}

export function coreWorkout(level: 1 | 2 | 3, longestPlankSec: number, equipment: readonly Equipment[]): Workout {
  const plank = plankTarget(level, longestPlankSec);
  const hanging = pick(
    level === 3
      ? [
          { exerciseId: 'hanging_legraise', amount: 8 },
          { exerciseId: 'ab_wheel', amount: 10 },
          { exerciseId: 'legraise', amount: 15 },
        ]
      : level === 2
        ? [
            { exerciseId: 'hanging_kneeraise', amount: 10 },
            { exerciseId: 'ab_wheel', amount: 6 },
            { exerciseId: 'legraise', amount: 12 },
          ]
        : [{ exerciseId: 'legraise_bent', amount: 10 }],
    equipment,
  );
  const bug = pick(
    level === 3
      ? [
          { exerciseId: 'deadbug_weight', amount: 20 },
          { exerciseId: 'deadbug', amount: 24 },
        ]
      : [{ exerciseId: 'deadbug', amount: level === 2 ? 16 : 12 }],
    equipment,
  );
  const steps: WorkoutStep[] = [
    timed(level === 1 && longestPlankSec < 20 ? 'plank_knee' : 'plank', plank, 20),
    step(hanging, 20),
    counted('crunch_bicycle', level === 1 ? 16 : level === 2 ? 24 : 30, 20),
    step(bug, 20),
    timed('hollow_hold', level === 1 ? 20 : level === 2 ? 30 : 45, 20),
    timed(level === 1 ? 'mountain' : 'plank_reach', level === 1 ? 30 : 40, 20),
    timed('plank_side', level === 1 ? 20 : level === 2 ? 30 : 45, 20),
  ];
  return { templateId: `core-${level}`, kind: 'core', level, steps: rounds(withSides(steps), level === 3 ? 3 : 2, 60) };
}

/** Full body session; exercises follow the selected equipment. */
export function bodyWorkout(level: 1 | 2 | 3, equipment: readonly Equipment[], maxPushups: number, variantSeed = 0): Workout {
  const scale = level === 1 ? 0.8 : level === 2 ? 1 : 1.25;
  const n = (v: number) => Math.max(5, Math.round(v * scale));
  const rand = seededRandom(variantSeed + 7);
  const either = <T>(a: T, b: T) => (rand() < 0.5 ? a : b);

  const legs = pick(
    [
      either({ exerciseId: 'db_goblet_squat' as ExerciseId, amount: n(12) }, { exerciseId: 'db_goblet_squat' as ExerciseId, amount: n(15) }),
      { exerciseId: 'squat', amount: n(15) },
    ],
    equipment,
  );
  const lunges = pick(
    [
      { exerciseId: 'db_lunge', amount: n(16) },
      { exerciseId: 'lunge', amount: n(20) },
    ],
    equipment,
  );
  const push: Choice =
    maxPushups < 3
      ? { exerciseId: 'pushup_incline', amount: 8 }
      : maxPushups < 8
        ? { exerciseId: 'pushup_knee', amount: Math.max(5, maxPushups) }
        : { exerciseId: 'pushup_std', amount: Math.max(5, Math.round(maxPushups * 0.4)) };
  const pull = pick(
    [
      { exerciseId: 'pullup', amount: n(5) },
      { exerciseId: 'db_row', amount: n(20) },
      { exerciseId: 'band_row', amount: n(15) },
      { exerciseId: 'row_inverted', amount: n(8) },
      { exerciseId: 'towel_row', amount: n(12) },
    ],
    equipment,
  );
  const hinge = pick(
    [
      { exerciseId: 'kb_swing', amount: n(15) },
      level >= 3 ? { exerciseId: 'bridge_single', amount: n(20) } : { exerciseId: 'glute_bridge', amount: n(15) },
    ],
    equipment,
  );
  const extra = pick(
    [
      { exerciseId: 'dip_bar', amount: n(8) },
      { exerciseId: 'db_shoulder_press', amount: n(12) },
      { exerciseId: 'band_pullapart', amount: n(15) },
      { exerciseId: 'dip_chair', amount: n(10) },
      { exerciseId: 'superman', amount: n(12) },
    ],
    equipment,
  );
  const steps: WorkoutStep[] = [
    step(legs, 40),
    step(push, 40),
    step(lunges, 40),
    step(pull, 40),
    step(hinge, 40),
    step(extra, 40),
    counted('superman', n(12), 40),
    timed('plank', level === 1 ? 30 : level === 2 ? 45 : 60, 40),
  ];
  const unique = steps.filter((s, i) => steps.findIndex((o) => o.exerciseId === s.exerciseId) === i);
  return { templateId: `body-${level}`, kind: 'body', level, steps: rounds(unique, level === 1 ? 2 : 3, 90) };
}

/** 40 s work, 20 s rest. */
export function hiitWorkout(equipment: readonly Equipment[]): Workout {
  const ids: ExerciseId[] = [
    'jumping_jack',
    'high_knees',
    'burpee',
    'mountain',
    equipment.includes('rope') ? 'rope' : 'skater',
  ];
  return {
    templateId: 'hiit',
    kind: 'hiit',
    steps: rounds(
      ids.map((id) => timed(id, 40, 20)),
      3,
      60,
    ),
  };
}

/** Rough duration in seconds (reps take about three seconds each). */
export function estimateSeconds(steps: WorkoutStep[]): number {
  return steps.reduce((total, s) => {
    const work = s.seconds ?? (s.reps ?? 10) * 3 * (exercise(s.exerciseId)?.perSide ? 1.5 : 1);
    return total + work + s.restAfter;
  }, 0);
}

export const estimateMinutes = (steps: WorkoutStep[]) => Math.max(1, Math.round(estimateSeconds(steps) / 60));

/** Energy of finished steps from their MET values. */
export function stepsKcal(done: { exerciseId: string; seconds: number }[], weightKg = DEFAULT_WEIGHT_KG): number {
  return Math.round(done.reduce((total, d) => total + metKcal(exercise(d.exerciseId)?.met ?? 4, weightKg, d.seconds), 0));
}

/** The planned push-up session as a list of player steps. */
export function pushWorkout(plan: Pick<PushPlan, 'kind' | 'variant' | 'targets' | 'rests' | 'amrapLast' | 'tempoDown'>): Workout {
  const test = plan.kind === 'test';
  return {
    templateId: test ? 'push-test' : 'push',
    kind: 'push',
    steps: plan.targets.map((reps, i) => ({
      exerciseId: plan.variant,
      reps,
      amrap: test || (plan.amrapLast && i === plan.targets.length - 1),
      restAfter: plan.rests[i] ?? 0,
      phase: 'main',
      planIndex: i,
      tempoDown: plan.tempoDown,
      round: i + 1,
      rounds: plan.targets.length,
    })),
  };
}

export interface DayContext {
  push: PushPlan;
  coreLevel: 1 | 2 | 3;
  longestPlankSec: number;
  equipment: readonly Equipment[];
  max: number;
  /** Changes the exercise choice of full body days from day to day. */
  seed: number;
}

/** The player workout for a planned day type. Runs and rest days have none. */
export function workoutFor(type: DayPlanType, ctx: DayContext): Workout | undefined {
  switch (type) {
    case 'push':
      return ctx.push.blocked ? undefined : pushWorkout(ctx.push);
    case 'core':
      return coreWorkout(ctx.coreLevel, ctx.longestPlankSec, ctx.equipment);
    case 'body':
      return bodyWorkout(ctx.coreLevel, ctx.equipment, ctx.max, ctx.seed);
    case 'hiit':
      return hiitWorkout(ctx.equipment);
    case 'mobility':
      return mobility();
    default:
      return undefined;
  }
}
