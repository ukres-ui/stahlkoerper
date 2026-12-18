/**
 * What the camera looks at for each exercise. Start and end of a repetition and the upright or lying
 * posture are derived from the figure (derive.ts); only where the figure cannot know the limits
 * (how much a hip may sag) numbers are written out here.
 */
import { ALL_PUSHUPS, exercise, type ExerciseId } from '../exercises';
import type { FormRule, HintKey, MetricRef, TrackSpec } from './spec';

const reps = (lead: MetricRef, shallow: HintKey, extra: Partial<TrackSpec> = {}): TrackSpec => ({ kind: 'reps', view: 'side', lead, shallow, ...extra });
const hold = (rules: FormRule[], extra: Partial<TrackSpec> = {}): TrackSpec => ({ kind: 'hold', view: 'side', rules, ...extra });

/** Leaning far forward in a squat or lunge: the chest should stay up. */
const chestUp = (minus: number): FormRule => ({ metric: 'trunk', when: 'peak', minus, below: 'chestUp' });

/** Body line of a plank: the hip neither sags nor pikes. Positive values mean a hanging hip. */
const plankLine = (metric: 'line' | 'lineKnee' = 'line', loose = 0): FormRule => ({
  metric,
  center: 0,
  minus: 0.15 + loose,
  plus: 0.13 + loose,
  below: 'hipDown',
  above: 'hipUp',
  soft: 0.04,
});
/** Lying flat on the floor is not a plank: the shoulders must be up on the arms. */
const proppedUp: FormRule = { metric: 'prop', center: 0.3, minus: 0, below: 'position' };
/** With one arm in the air (side plank, reaching) the arm that carries decides. */
const proppedOnOne: FormRule = { ...proppedUp, combine: 'max' };
const elbowsUnder: FormRule = { metric: 'stack', center: 0, plus: 0.42, above: 'elbowsUnder' };
const legsLong: FormRule = { metric: 'knee', center: 180, minus: 32, below: 'legsLong' };

const squat = reps({ metric: 'knee' }, 'deeper', { rules: [chestUp(18)] });
const lunge = reps({ metric: 'knee', combine: 'min' }, 'deeper', { rules: [{ metric: 'trunk', minus: 30, below: 'chestUp' }] });
const elbowPull = reps({ metric: 'elbow' }, 'pullHigher');

export const TRACK_SPECS: Partial<Record<ExerciseId, TrackSpec>> = {
  /* ---------- holding ---------- */
  plank: hold([proppedUp, legsLong, plankLine(), elbowsUnder], { posture: [0, 40] }),
  plank_knee: hold([proppedUp, plankLine('lineKnee', 0.02), elbowsUnder], { posture: [0, 45] }),
  plank_reach: hold([proppedOnOne, legsLong, plankLine('line', 0.03)], { posture: [0, 42] }),
  plank_side: hold([proppedOnOne, { ...legsLong, combine: 'mean' }, { ...plankLine('line', 0.03), combine: 'mean' }], { posture: [0, 52] }),
  hollow_hold: hold([{ metric: 'line', center: 0.14, minus: 0, below: 'liftMore', soft: 0.04 }], { posture: [0, 50] }),
  // Hanging from a bar: the arms stay long and the body hangs upright (no pulling, no shrugging up).
  dead_hang: hold([{ metric: 'elbow', combine: 'mean', center: 180, minus: 30, below: 'extend', soft: 8 }], { posture: [55, 90] }),
  // The legs stay up while they kick: the lower of the two never comes close to the floor.
  flutter_kicks: hold([{ metric: 'body', combine: 'max', center: 160, plus: 12, above: 'legsUp', soft: 5 }], { posture: [0, 35] }),
  wall_sit: hold(
    [
      { metric: 'knee', center: 92, minus: 26, plus: 24, below: 'notSoDeep', above: 'lower', soft: 6 },
      { metric: 'trunk', center: 90, minus: 18, below: 'backWall' },
    ],
    { posture: [48, 90] },
  ),

  /* ---------- legs ---------- */
  squat,
  squat_box: squat,
  squat_jump: reps({ metric: 'knee' }, 'deeper', { minRepMs: 260 }),
  squat_pistol_assist: reps({ metric: 'knee', combine: 'min' }, 'deeper'),
  db_goblet_squat: squat,
  lunge,
  lunge_walk: lunge,
  db_lunge: lunge,
  // Both knees are already bent at the top, so half the way is a small step: ask for a bit more.
  db_split_squat: { ...lunge, depth: 0.7 },
  db_rdl: reps({ metric: 'hip' }, 'deeper'),
  glute_bridge: reps({ metric: 'hip' }, 'pressUp'),
  bridge_single: reps({ metric: 'hip', combine: 'max' }, 'pressUp'),
  kb_swing: reps({ metric: 'hip' }, 'extend', { minRepMs: 260, posture: [25, 90] }),

  /* ---------- core ---------- */
  crunch: reps({ metric: 'trunk' }, 'higher', { depth: 0.55 }),
  situp: reps({ metric: 'trunk' }, 'higher'),
  situp_weighted: reps({ metric: 'trunk' }, 'higher'),
  // A squat folds the hip the same way: only count while the trunk is clearly leaning back.
  vup: reps({ metric: 'hip' }, 'higher', { posture: [0, 70] }),
  crunch_reverse: reps({ metric: 'hip' }, 'kneeHigher'),
  crunch_bicycle: reps({ metric: 'knee', combine: 'diff' }, 'legsLong', { minRepMs: 250 }),
  legraise: reps({ metric: 'body' }, 'legsUp'),
  legraise_bent: reps({ metric: 'hip' }, 'legsUp'),
  hanging_kneeraise: reps({ metric: 'hip' }, 'kneeHigher'),
  hanging_legraise: reps({ metric: 'body' }, 'legsUp'),
  deadbug: reps({ metric: 'knee', combine: 'diff' }, 'legsLong'),
  deadbug_weight: reps({ metric: 'knee', combine: 'diff' }, 'legsLong'),
  mountain: reps({ metric: 'hip', combine: 'diff' }, 'kneeHigher', {
    minRepMs: 180,
    rules: [{ metric: 'rise', plus: 0.3, above: 'hipDown' }],
  }),
  superman: reps({ metric: 'line' }, 'higher', { depth: 0.55 }),
  back_extension: reps({ metric: 'line' }, 'higher', { depth: 0.55 }),
  ab_wheel: reps({ metric: 'arm' }, 'extend', { posture: [0, 50] }),

  /* ---------- pulling and pressing ---------- */
  dip_chair: reps({ metric: 'elbow' }, 'deeper'),
  dip_bar: reps({ metric: 'elbow' }, 'deeper'),
  pullup: reps({ metric: 'elbow', combine: 'mean' }, 'pullHigher', { view: 'front' }),
  pullup_wide: reps({ metric: 'elbow', combine: 'mean' }, 'pullHigher', { view: 'front' }),
  chinup: reps({ metric: 'elbow', combine: 'mean' }, 'pullHigher', { view: 'front' }),
  pullup_negative: reps({ metric: 'elbow', combine: 'mean' }, 'pullHigher', { view: 'front' }),
  row_inverted: reps({ metric: 'elbow' }, 'pullHigher', { posture: [0, 45] }),
  db_row: elbowPull,
  band_row: elbowPull,
  towel_row: elbowPull,
  db_curl: reps({ metric: 'elbow' }, 'higher'),
  db_hammer_curl: reps({ metric: 'elbow' }, 'higher'),
  db_concentration_curl: reps({ metric: 'elbow' }, 'higher'),
  db_triceps_extension: reps({ metric: 'elbow' }, 'deeper'),
  db_lateral_raise: reps({ metric: 'arm', combine: 'mean' }, 'higher', { view: 'front' }),
  db_front_raise: reps({ metric: 'arm' }, 'higher'),
  db_shoulder_press: reps({ metric: 'elbow', combine: 'mean' }, 'extend', { view: 'front' }),
  db_floor_press: reps({ metric: 'elbow' }, 'extend'),
  // Arms spread to the sides: the wrists move apart in the front view.
  band_pullapart: reps({ metric: 'span' }, 'spread', { view: 'front' }),
  db_rear_fly: reps({ metric: 'span' }, 'spread', { view: 'front' }),

  /* ---------- cardio ---------- */
  jumping_jack: reps({ metric: 'arm', combine: 'mean' }, 'armsUp', { view: 'front', minRepMs: 220 }),
  high_knees: reps({ metric: 'hip', combine: 'diff' }, 'kneeHigher', { minRepMs: 160 }),
  burpee: reps({ metric: 'trunk' }, 'allDown', { minRepMs: 600 }),
};

/** How an exercise is done in the app: with its own push-up counter, the generic camera, by tapping or against the clock. */
export type PracticeMode = 'pushup' | 'camera' | 'tap' | 'timer';

export function trackSpec(id: string): TrackSpec | undefined {
  return TRACK_SPECS[id as ExerciseId];
}

/** The best way to do this exercise. Exercises the camera cannot judge fall back to tapping or the timer. */
export function practiceMode(id: string): PracticeMode {
  if (ALL_PUSHUPS.has(id)) return 'pushup';
  if (trackSpec(id)) return 'camera';
  return exercise(id)?.measure === 'reps' ? 'tap' : 'timer';
}

export const hasCamera = (id: string) => practiceMode(id) === 'pushup' || practiceMode(id) === 'camera';
