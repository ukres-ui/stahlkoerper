/**
 * Ready-made workouts by goal, level and length. Each one is a pool of exercises in a fixed order;
 * how many of them are used and how many rounds are done follows from the length, so a five minute
 * session is not just a thirty minute one cut short.
 */
import { ALL_PUSHUPS, exercise, type ExerciseId } from './exercises';
import type { Equipment, FocusId, WorkoutSession } from './types';
import { changeOf, climb, rangeOf, targetFor, usable, type Context, type Target } from './progression';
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

/* ---------- programs that grow with the person (domain/progression.ts) ---------- */

export interface Dynamic {
  workout: Workout;
  /** One per exercise, in order: what to show as harder or easier. */
  targets: Target[];
}

/** From these exercise lists the first usable one is taken; each list goes from easy to hard. */
type Slot = ExerciseId[][];

/** From this sixpack level on a harder variation is offered. */
const UNLOCK: Partial<Record<ExerciseId, number>> = {
  hollow_hold: 2,
  plank_reach: 3,
  hanging_kneeraise: 3,
  deadbug_weight: 3,
  vup: 4,
  db_russian_twist: 4,
  situp_weighted: 5,
  hanging_legraise: 6,
};

const CORE = {
  plank: ['plank_knee', 'plank', 'plank_reach'],
  upper: ['crunch', 'situp', 'vup'],
  weighted: ['crunch', 'situp', 'situp_weighted'],
  lower: ['crunch_reverse', 'legraise_bent', 'legraise', 'hanging_kneeraise', 'hanging_legraise'],
  waist: ['heel_touch', 'crunch_bicycle'],
  twist: ['twist_russian', 'db_russian_twist'],
  hold: ['deadbug', 'hollow_hold'],
  control: ['deadbug', 'deadbug_weight'],
  flutter: ['flutter_kicks'],
  side: ['plank_side'],
  climber: ['mountain'],
  back: ['superman', 'back_extension'],
} satisfies Record<string, ExerciseId[]>;

/** Three core days in turn. Short sessions take the first five. */
const SIXPACK_DAYS: (keyof typeof CORE)[][] = [
  ['plank', 'upper', 'lower', 'waist', 'side', 'flutter', 'control'],
  ['weighted', 'lower', 'hold', 'twist', 'back', 'climber', 'side'],
  ['upper', 'flutter', 'plank', 'waist', 'lower', 'back', 'twist'],
];

export const SIXPACK = { perLevel: 4, maxLevel: 12 } as const;

/** Days with core training of any kind, the same sessions the core badges count. */
export const coreDays = (sessions: readonly Pick<WorkoutSession, 'templateId' | 'day'>[]) => new Set(sessions.filter((w) => w.templateId.startsWith('core')).map((w) => w.day)).size;

export function sixpackLevel(days: number, longestPlankSec: number) {
  // Whoever already holds long planks does not start at the bottom.
  const head = longestPlankSec >= 90 ? 2 : longestPlankSec >= 60 ? 1 : 0;
  const level = Math.min(SIXPACK.maxLevel, 1 + head + Math.floor(days / SIXPACK.perLevel));
  const top = level === SIXPACK.maxLevel;
  return { level, inLevel: top ? SIXPACK.perLevel : days % SIXPACK.perLevel, toNext: top ? 0 : SIXPACK.perLevel - (days % SIXPACK.perLevel) };
}

export const sixpackShape = (level: number) => ({
  exercises: level >= 7 ? 7 : level >= 3 ? 6 : 5,
  laps: level >= 4 ? 3 : 2,
  rest: level >= 7 ? 15 : level >= 3 ? 20 : 25,
  roundRest: level >= 7 ? 45 : 60,
});

/** What reaching this level opens up: for the card and for the celebration. */
export function levelNews(level: number, ctx: Pick<Context, 'equipment' | 'inventory' | 'young'>) {
  const now = sixpackShape(level);
  const before = sixpackShape(level - 1);
  return {
    unlocked: (Object.keys(UNLOCK) as ExerciseId[]).filter((id) => UNLOCK[id] === level && usable(id, ctx)),
    moreExercises: now.exercises > before.exercises,
    moreLaps: now.laps > before.laps,
    shorterRest: now.rest < before.rest,
  };
}

function pick(slots: Slot[], ctx: Context, limit: number, options: (ladder: ExerciseId[]) => Parameters<typeof climb>[2]): Target[] {
  const out: Target[] = [];
  for (const slot of slots) {
    if (out.length >= limit) break;
    for (const ladder of slot) {
      const target = climb(ladder, ctx, options(ladder));
      if (target && !out.some((o) => o.exerciseId === target.exerciseId)) {
        out.push(target);
        break;
      }
    }
  }
  return out;
}

function layTargets(targets: Target[], laps: number, rest: number, roundRest: number): WorkoutStep[] {
  const plain = targets.map((t): WorkoutStep => ({ ...step({ exerciseId: t.exerciseId, amount: t.amount }, rest), load: t.load }));
  const all = rounds(withSides(plain), laps, roundRest);
  // One set more for whatever has no heavier weight left.
  targets.forEach((t, i) => {
    if (!t.extraSets) return;
    all[all.length - 1]!.restAfter = rest;
    all.push(...withSides([plain[i]!]).map((s) => ({ ...s })));
    all[all.length - 1]!.restAfter = 0;
  });
  return all;
}

export function sixpackWorkout(ctx: Context, days: number, longestPlankSec: number): Dynamic {
  const { level } = sixpackLevel(days, longestPlankSec);
  const shape = sixpackShape(level);
  const slots = SIXPACK_DAYS[days % SIXPACK_DAYS.length]!.map((key): Slot => [CORE[key]]);
  const targets = pick(slots, ctx, shape.exercises, (ladder) => ({
    start: ladder === CORE.plank ? (longestPlankSec >= 20 ? 1 : 0) : level >= 5 ? 1 : 0,
    allowed: (id) => level >= (UNLOCK[id] ?? 1),
  })).map((t) => {
    // Something new at a higher level does not start at the very bottom.
    if (t.why !== 'start') return t;
    const range = rangeOf(t.exerciseId);
    return { ...t, amount: Math.min(range.hi, t.amount + Math.floor((level - 1) / 3) * range.step) };
  });
  return { workout: { templateId: 'core-six', kind: 'core', level, steps: layTargets(targets, shape.laps, shape.rest, shape.roundRest) }, targets };
}

export type StrengthFocus = Exclude<FocusId, 'sixpack'>;

const PULL: ExerciseId[] = ['dead_hang', 'pullup_negative', 'chinup', 'pullup'];
const BACK_LOW: ExerciseId[] = ['superman', 'back_extension'];
const PLANK: ExerciseId[] = ['plank_knee', 'plank'];
const PUSH: ExerciseId[] = ['pushup_incline', 'pushup_knee', 'pushup_std'];

/** Per focus: dumbbells and the bar where there are any, body weight otherwise. */
const FOCUS_SLOTS: Record<StrengthFocus, Slot[]> = {
  arms: [[['db_curl'], ['towel_row']], [['db_triceps_extension'], ['dip_chair'], PUSH], [['db_hammer_curl'], ['band_row']], [PULL, ['row_inverted']], [['db_concentration_curl'], PLANK]],
  back: [[PULL, ['row_inverted'], ['towel_row']], [['db_row'], ['band_row'], ['towel_row']], [['db_rear_fly'], ['band_pullapart']], [BACK_LOW], [['db_shrug'], PLANK]],
  legs: [[['db_goblet_squat'], ['squat']], [['db_split_squat'], ['lunge']], [['db_rdl'], ['glute_bridge', 'bridge_single']], [['db_calf_raise'], ['calf_raise']], [['wall_sit']]],
  shoulders: [[['db_shoulder_press'], PUSH], [['db_lateral_raise'], ['band_pullapart']], [['db_front_raise'], ['plank_reach']], [['db_rear_fly'], BACK_LOW], [PLANK]],
  chest: [[['db_floor_press'], ['pushup_wall']], [PUSH], [['dip_chair'], ['pushup_wide']], [PLANK]],
};

export const focusTemplate = (focus: StrengthFocus) => `body-focus-${focus}`;

export function focusWorkout(focus: StrengthFocus, ctx: Context, sessions: readonly Pick<WorkoutSession, 'templateId'>[], maxPushups: number): Dynamic {
  const targets = pick(FOCUS_SLOTS[focus], ctx, 5, (ladder) => ({ start: ladder === PUSH ? (maxPushups >= 8 ? 2 : maxPushups >= 3 ? 1 : 0) : 0 }));
  const templateId = focusTemplate(focus);
  // Two rounds to learn the movements, three afterwards.
  const laps = sessions.filter((w) => w.templateId === templateId).length >= 2 ? 3 : 2;
  return { workout: { templateId, kind: 'body', steps: layTargets(targets, laps, 45, 75) }, targets };
}

/** A ready-made workout with the same exercises, at the amounts and weights the person is at now. */
export function adaptWorkout(workout: Workout, ctx: Context): Dynamic {
  const targets = new Map<ExerciseId, Target>();
  const steps = workout.steps.map((s): WorkoutStep => {
    const ex = exercise(s.exerciseId);
    // The push-up plan has its own rules, and cardio and mobility stay as written.
    if (s.phase !== 'main' || !ex || ex.family === 'cardio' || ex.family === 'mobility' || ALL_PUSHUPS.has(s.exerciseId)) return s;
    const base = s.seconds ?? s.reps ?? rangeOf(s.exerciseId).lo;
    let target = targets.get(s.exerciseId);
    if (!target) {
      target = targetFor(s.exerciseId, ctx, base, Math.max(base, rangeOf(s.exerciseId).max));
      if (!target.load) {
        // A program stays recognisable: never less than half or more than double of what is written.
        target.amount = Math.max(Math.round(base * 0.5), Math.min(target.amount, base * 2));
        target.change = changeOf(target.amount, 0, undefined, target.last);
      }
      targets.set(s.exerciseId, target);
    }
    return s.seconds ? { ...s, seconds: target.amount, load: target.load } : { ...s, reps: target.amount, load: target.load };
  });
  // One set more for whatever has no heavier weight left, right after its last set.
  for (const target of targets.values()) {
    if (!target.extraSets) continue;
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i]!;
      if (s.exerciseId !== target.exerciseId || s.phase !== 'main') continue;
      steps.splice(i, 1, { ...s, restAfter: s.restAfter || 45 }, { ...s });
      break;
    }
  }
  return { workout: { ...workout, steps }, targets: [...targets.values()] };
}
