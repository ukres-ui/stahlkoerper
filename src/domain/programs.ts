/**
 * Ready-made workouts by goal, level and length. Each one is a pool of exercises in a fixed order;
 * how many of them are used and how many rounds are done follows from the length, so a five minute
 * session is not just a thirty minute one cut short.
 */
import type { ExerciseId } from './exercises';
import type { Equipment } from './types';
import { estimateSeconds, rounds, step, withSides, type Choice, type Workout, type WorkoutStep } from './workouts';

export type ProgramGoal = 'push' | 'core' | 'legs' | 'body' | 'mobility' | 'cardio';
export const PROGRAM_GOALS: readonly ProgramGoal[] = ['push', 'core', 'legs', 'body', 'cardio', 'mobility'];
export const PROGRAM_MINUTES = [5, 10, 15, 20, 30] as const;
export type ProgramMinutes = (typeof PROGRAM_MINUTES)[number];
export type ProgramLevel = 1 | 2 | 3;

export interface Program {
  id: string;
  /** Key of name and description in i18n/coach.de.ts. */
  key: string;
  goal: ProgramGoal;
  level: ProgramLevel;
  minutes: ProgramMinutes;
  /** Everything that is needed; empty for body weight only. */
  equipment: Equipment[];
  /** Exercise shown as the picture of the program. */
  focus: ExerciseId;
}

interface Pool {
  key: string;
  goal: ProgramGoal;
  level: ProgramLevel;
  lengths: ProgramMinutes[];
  /** Pause after each exercise and after each round, in seconds. */
  rest: number;
  roundRest: number;
  equipment?: Equipment[];
  /** In this order; shorter sessions use the first ones. Amounts are repetitions or seconds, per side where the exercise is one-sided. */
  items: [ExerciseId, number][];
}

const pool = (goal: ProgramGoal, level: ProgramLevel, lengths: ProgramMinutes[], rest: number, roundRest: number, items: [ExerciseId, number][]): Pool => ({
  key: `${goal}${level}`,
  goal,
  level,
  lengths,
  rest,
  roundRest,
  items,
});

const POOLS: Pool[] = [
  /* ---------- push-up strength ---------- */
  pool('push', 1, [5, 10], 30, 60, [
    ['pushup_incline', 8],
    ['plank_knee', 20],
    ['pushup_knee', 6],
    ['superman', 10],
    ['pushup_wall', 12],
    ['towel_row', 10],
  ]),
  pool('push', 2, [10, 15], 30, 60, [
    ['pushup_std', 8],
    ['plank', 40],
    ['pushup_wide', 8],
    ['superman', 12],
    ['pushup_knee', 12],
    ['towel_row', 12],
    ['pushup_diamond', 6],
  ]),
  pool('push', 3, [15, 20], 30, 75, [
    ['pushup_std', 15],
    ['plank_reach', 40],
    ['pushup_diamond', 10],
    ['superman', 15],
    ['pushup_wide', 14],
    ['pushup_pseudo', 8],
    ['mountain', 30],
    ['pushup_archer', 5],
  ]),

  /* ---------- core ---------- */
  pool('core', 1, [5, 10, 15], 20, 45, [
    ['plank_knee', 25],
    ['crunch', 12],
    ['glute_bridge', 12],
    ['deadbug', 12],
    ['legraise_bent', 10],
    ['superman', 10],
    ['plank_side', 15],
  ]),
  pool('core', 2, [5, 10, 15], 20, 45, [
    ['plank', 40],
    ['crunch_bicycle', 20],
    ['legraise', 12],
    ['plank_side', 25],
    ['deadbug', 16],
    ['superman', 14],
    ['hollow_hold', 25],
    ['mountain', 30],
  ]),
  pool('core', 3, [5, 10, 20], 15, 40, [
    ['plank', 60],
    ['legraise', 16],
    ['hollow_hold', 40],
    ['crunch_bicycle', 30],
    ['plank_side', 40],
    ['mountain', 40],
    ['plank_reach', 40],
    ['twist_russian', 24],
  ]),

  /* ---------- legs ---------- */
  pool('legs', 1, [10, 15], 30, 60, [
    ['squat', 12],
    ['glute_bridge', 12],
    ['lunge', 6],
    ['wall_sit', 20],
    ['high_knees', 20],
    ['superman', 10],
  ]),
  pool('legs', 2, [10, 20], 30, 60, [
    ['squat', 18],
    ['lunge', 10],
    ['wall_sit', 40],
    ['glute_bridge', 18],
    ['squat_jump', 10],
    ['bridge_single', 10],
    ['skater', 30],
  ]),
  pool('legs', 3, [15, 30], 25, 60, [
    ['squat_jump', 15],
    ['lunge_walk', 12],
    ['wall_sit', 60],
    ['bridge_single', 14],
    ['squat', 25],
    ['skater', 40],
    ['squat_pistol_assist', 6],
    ['burpee', 30],
  ]),

  /* ---------- whole body ---------- */
  pool('body', 1, [10, 20], 30, 60, [
    ['squat', 12],
    ['pushup_knee', 6],
    ['glute_bridge', 12],
    ['plank_knee', 25],
    ['jumping_jack', 30],
    ['superman', 10],
    ['lunge', 6],
    ['crunch', 12],
  ]),
  pool('body', 2, [15, 20, 30], 30, 60, [
    ['squat', 18],
    ['pushup_std', 10],
    ['lunge', 10],
    ['plank', 40],
    ['burpee', 30],
    ['superman', 14],
    ['towel_row', 12],
    ['crunch_bicycle', 20],
  ]),
  pool('body', 3, [20, 30], 25, 60, [
    ['squat_jump', 14],
    ['pushup_std', 18],
    ['lunge_walk', 12],
    ['plank_reach', 45],
    ['burpee', 40],
    ['bridge_single', 14],
    ['pushup_diamond', 10],
    ['legraise', 15],
  ]),

  /* ---------- endurance ---------- */
  pool('cardio', 1, [5, 10], 25, 45, [
    ['jumping_jack', 30],
    ['high_knees', 20],
    ['squat', 12],
    ['skater', 25],
    ['mountain', 20],
  ]),
  pool('cardio', 2, [5, 10, 15], 20, 45, [
    ['jumping_jack', 40],
    ['high_knees', 30],
    ['burpee', 30],
    ['skater', 40],
    ['mountain', 30],
    ['squat_jump', 10],
  ]),
  pool('cardio', 3, [10, 15, 20], 15, 40, [
    ['burpee', 40],
    ['high_knees', 40],
    ['mountain', 40],
    ['squat_jump', 15],
    ['skater', 45],
    ['jumping_jack', 50],
  ]),

  /* ---------- mobility ---------- */
  pool('mobility', 1, [5, 10], 8, 15, [
    ['mob_arm_circles', 30],
    ['mob_catcow', 30],
    ['mob_hip_circles', 30],
    ['mob_child', 35],
    ['mob_chest', 30],
    ['mob_wrists', 30],
    ['mob_hamstring', 35],
  ]),
  pool('mobility', 2, [10, 15], 8, 15, [
    ['mob_arm_circles', 40],
    ['mob_wrists', 40],
    ['mob_catcow', 40],
    ['mob_hip_circles', 40],
    ['mob_lunge_rotation', 30],
    ['mob_chest', 40],
    ['mob_child', 45],
    ['mob_cobra', 35],
    ['mob_hamstring', 45],
    ['mob_quad', 30],
  ]),
  pool('mobility', 3, [10, 20], 8, 15, [
    ['mob_catcow', 45],
    ['mob_lunge_rotation', 40],
    ['mob_cobra', 45],
    ['mob_hamstring', 50],
    ['mob_quad', 40],
    ['mob_child', 50],
    ['glute_bridge', 15],
    ['mob_chest', 45],
    ['deadbug', 16],
    ['mob_hip_circles', 45],
  ]),

  /* ---------- with equipment ---------- */
  {
    key: 'bar',
    goal: 'body',
    level: 2,
    lengths: [15],
    rest: 40,
    roundRest: 75,
    equipment: ['pullup_bar'],
    items: [
      ['pullup', 4],
      ['pushup_std', 10],
      ['hanging_kneeraise', 8],
      ['squat', 18],
      ['plank', 40],
    ],
  },
  {
    key: 'dumbbell',
    goal: 'body',
    level: 2,
    lengths: [20],
    rest: 35,
    roundRest: 75,
    equipment: ['dumbbells'],
    items: [
      ['db_goblet_squat', 12],
      ['db_floor_press', 12],
      ['db_row', 10],
      ['db_shoulder_press', 10],
      ['db_lunge', 8],
      ['db_curl', 12],
      ['plank', 40],
    ],
  },
  {
    key: 'rope',
    goal: 'cardio',
    level: 2,
    lengths: [10],
    rest: 20,
    roundRest: 45,
    equipment: ['rope'],
    items: [
      ['rope', 45],
      ['squat', 15],
      ['rope', 45],
      ['mountain', 30],
      ['jumping_jack', 40],
    ],
  },
];

const idOf = (p: Pool, minutes: number) => `${p.key}-${minutes}`;

export const PROGRAMS: readonly Program[] = POOLS.flatMap((p) =>
  p.lengths.map((minutes) => ({ id: idOf(p, minutes), key: p.key, goal: p.goal, level: p.level, minutes, equipment: p.equipment ?? [], focus: p.items[0]![0] })),
);

export const program = (id: string) => PROGRAMS.find((p) => p.id === id);

function lay(p: Pool, count: number, laps: number, factor: number): WorkoutStep[] {
  const scaled = p.items.slice(0, count).map(([exerciseId, amount]): Choice => ({ exerciseId, amount: Math.max(4, Math.round(amount * factor)) }));
  const steps = scaled.map((choice) => {
    const s = step(choice, p.rest);
    // Timed steps in fives read better on the clock.
    return s.seconds ? { ...s, seconds: Math.max(15, Math.round(s.seconds / 5) * 5) } : s;
  });
  return rounds(withSides(steps), laps, p.roundRest);
}

/** Picks how many exercises and rounds fill the wanted time, then trims the amounts a little. */
function compose(p: Pool, minutes: number): WorkoutStep[] {
  const target = minutes * 60;
  let best: { count: number; laps: number; score: number } | undefined;
  const least = Math.min(p.items.length, minutes <= 5 ? 3 : 4);
  for (let count = least; count <= p.items.length; count++) {
    for (let laps = 1; laps <= 5; laps++) {
      const seconds = estimateSeconds(lay(p, count, laps, 1));
      // Close to the time first; then rather more different exercises than more rounds.
      const score = Math.abs(seconds - target) + laps * 6 - count * 4;
      if (!best || score < best.score) best = { count, laps, score };
    }
  }
  const { count, laps } = best!;
  const factor = Math.min(1.3, Math.max(0.75, target / estimateSeconds(lay(p, count, laps, 1))));
  // Pauses do not scale, so correct once more against the real estimate.
  const again = Math.min(1.4, Math.max(0.7, factor * (target / estimateSeconds(lay(p, count, laps, factor)))));
  return lay(p, count, laps, again);
}

const KIND: Record<ProgramGoal, Workout['kind']> = { push: 'body', core: 'core', legs: 'body', body: 'body', cardio: 'hiit', mobility: 'mobility' };
/** Core, whole body and interval programs also tick off a planned day of that kind. */
const PREFIX: Record<ProgramGoal, string> = { push: 'prog', core: 'core-prog', legs: 'prog', body: 'body-prog', cardio: 'hiit-prog', mobility: 'prog' };

export function buildProgram(id: string): Workout | undefined {
  const found = program(id);
  const source = found && POOLS.find((p) => idOf(p, found.minutes) === id);
  if (!found || !source) return undefined;
  return { templateId: `${PREFIX[found.goal]}-${id}`, kind: KIND[found.goal], level: found.level, steps: compose(source, found.minutes) };
}
