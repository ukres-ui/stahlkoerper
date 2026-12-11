/**
 * How hard the next set of an exercise should be. Pure: saved sets and sessions in, a target out.
 * In short: the same amount twice means a little more; at the top of the range comes the next weight
 * or the next harder variation; "too hard", a long break or slipping numbers mean a step back.
 */
import type { DayKey, DumbbellInventory, Equipment, Feel, SetLog, WorkoutSession } from './types';
import { exercise, isAvailable, type ExerciseId } from './exercises';
import { diffDays } from './dates';
import { countedReps } from './stats';
import { oneArmLoads, twoArmLoads } from './dumbbells';

export const PROGRESSION = {
  window: 3,
  breakDays: 14,
  longBreakDays: 42,
  breakFactor: 0.85,
  longBreakFactor: 0.7,
  deloadFactor: 0.8,
  /** How long a harder variation still counts as "where I am". */
  memoryDays: 60,
} as const;

/** Repetitions or seconds: start, where the next level begins, and the most before an extra set. */
export interface Range {
  lo: number;
  hi: number;
  max: number;
  step: number;
}

const RANGES: Partial<Record<ExerciseId, [number, number, number?]>> = {
  pushup_wall: [10, 20],
  pushup_incline: [8, 15],
  pushup_knee: [6, 15],
  pushup_std: [5, 20],
  plank_knee: [20, 45],
  plank: [20, 60],
  plank_reach: [20, 45],
  plank_side: [15, 40],
  hollow_hold: [15, 40],
  mountain: [20, 45],
  flutter_kicks: [20, 45],
  wall_sit: [20, 60],
  dead_hang: [10, 30],
  crunch: [10, 20, 25],
  situp: [8, 20, 24],
  situp_weighted: [8, 15, 20],
  vup: [5, 12, 15],
  crunch_bicycle: [14, 30, 36],
  crunch_reverse: [8, 16, 20],
  heel_touch: [14, 30, 36],
  legraise_bent: [8, 15, 18],
  legraise: [8, 16, 20],
  hanging_kneeraise: [6, 14, 16],
  hanging_legraise: [5, 12, 15],
  ab_wheel: [5, 12],
  deadbug: [10, 24, 28],
  deadbug_weight: [10, 20, 24],
  twist_russian: [16, 32, 40],
  db_russian_twist: [12, 28, 32],
  squat: [12, 25, 30],
  squat_box: [10, 18],
  lunge: [6, 14, 16],
  glute_bridge: [12, 24, 28],
  bridge_single: [8, 15],
  calf_raise: [12, 25, 30],
  superman: [8, 16],
  back_extension: [8, 16],
  towel_row: [8, 15],
  band_row: [10, 18],
  row_inverted: [5, 12],
  pullup_negative: [2, 5, 6],
  chinup: [3, 8, 10],
  pullup: [3, 8, 10],
  pullup_wide: [3, 8, 10],
  dip_chair: [6, 15],
  db_curl: [8, 15, 20],
  db_hammer_curl: [8, 15, 20],
  db_concentration_curl: [8, 15, 20],
  db_triceps_extension: [8, 15, 20],
  db_lateral_raise: [10, 15, 20],
  db_front_raise: [10, 15, 20],
  db_rear_fly: [10, 15, 20],
  db_shoulder_press: [8, 14, 18],
  db_floor_press: [8, 15, 20],
  db_row: [8, 15, 20],
  db_shrug: [10, 18, 24],
  db_rdl: [10, 15, 20],
  db_goblet_squat: [10, 18, 24],
  db_lunge: [6, 12, 16],
  db_split_squat: [6, 12, 16],
  db_calf_raise: [12, 25, 30],
};

export function rangeOf(id: ExerciseId): Range {
  const timed = exercise(id)?.measure === 'seconds';
  const [lo, hi, max] = RANGES[id] ?? (timed ? [15, 45] : [8, 15]);
  return { lo, hi, max: max ?? hi, step: timed ? 5 : 1 };
}

/* ---------- what was really done ---------- */

/** One exercise in one workout. */
export interface Done {
  day: DayKey;
  at: number;
  /** Typical set: repetitions or seconds. */
  value: number;
  sets: number;
  kg?: number;
  feel?: Feel;
}

/** The quick answer, or what an effort rating says when only that one was given. */
const feelOf = (w?: WorkoutSession): Feel | undefined => w?.feel ?? (w?.rpe === undefined ? undefined : w.rpe >= 9 ? 'hard' : w.rpe <= 3 ? 'easy' : undefined);

export function doneHistory(sets: readonly SetLog[], sessions: readonly WorkoutSession[], implausible: ReadonlySet<string> = new Set()): Map<string, Done[]> {
  const byId = new Map(sessions.map((w) => [w.id, w]));
  const groups = new Map<string, SetLog[]>();
  for (const s of sets) {
    if (implausible.has(s.id)) continue;
    const key = `${s.exerciseId}|${s.sessionId ?? s.day}`;
    const list = groups.get(key);
    if (list) list.push(s);
    else groups.set(key, [s]);
  }
  const out = new Map<string, Done[]>();
  for (const list of groups.values()) {
    list.sort((a, b) => a.at - b.at);
    const first = list[0]!;
    const timed = exercise(first.exerciseId)?.measure === 'seconds';
    const values = list.map((s) => (timed ? (s.seconds ?? 0) : countedReps(s))).filter((v) => v > 0).sort((a, b) => a - b);
    if (!values.length) continue;
    const done: Done = {
      day: first.day,
      at: first.at,
      // The lower median: one tired or one huge set says little.
      value: values[Math.floor((values.length - 1) / 2)]!,
      sets: values.length,
      kg: [...list].reverse().find((s) => s.weightKg)?.weightKg,
      feel: feelOf(first.sessionId ? byId.get(first.sessionId) : undefined),
    };
    const all = out.get(first.exerciseId);
    if (all) all.push(done);
    else out.set(first.exerciseId, [done]);
  }
  for (const all of out.values()) all.sort((a, b) => a.at - b.at);
  return out;
}

/* ---------- the next amount ---------- */

export type Why = 'start' | 'twice' | 'easy' | 'confirm' | 'best' | 'hard' | 'slipping' | 'break' | 'heavier' | 'lighter' | 'gear' | 'variant' | 'easier' | 'sets';

/** Performance fell off over the last workouts and no step back has happened yet. */
function slipping(history: readonly Done[]): boolean {
  if (history.length < PROGRESSION.window * 2) return false;
  const top = (list: readonly Done[]) => Math.max(...list.map((d) => d.value));
  const recent = top(history.slice(-PROGRESSION.window));
  const before = top(history.slice(-PROGRESSION.window * 2, -PROGRESSION.window));
  return recent < before && history[history.length - 1]!.value > before * PROGRESSION.deloadFactor;
}

/** The next amount at the same weight, not yet capped. `history` is oldest first. */
export function nextAmount(history: readonly Done[], range: Range, today: DayKey, base = range.lo): { amount: number; why: Why } {
  const last = history[history.length - 1];
  if (!last) return { amount: base, why: 'start' };
  let from = history.length - 1;
  while (from > 0 && history[from - 1]!.kg === last.kg) from--;
  const same = history.slice(from);
  const window = same.slice(-PROGRESSION.window);
  const current = Math.max(...window.map((d) => d.value));
  const grid = (v: number) => Math.max(range.step, Math.floor(v / range.step) * range.step);
  // Never ask for more than the smallest start when less was shown.
  const floor = grid(Math.min(range.lo, last.value));
  const gap = diffDays(last.day, today);

  if (gap > PROGRESSION.breakDays) {
    const factor = gap > PROGRESSION.longBreakDays ? PROGRESSION.longBreakFactor : PROGRESSION.breakFactor;
    return { amount: Math.max(floor, grid(current * factor)), why: 'break' };
  }
  if (last.feel === 'hard') return { amount: grid(last.value - range.step), why: 'hard' };
  if (slipping(same)) return { amount: Math.max(floor, grid(current * PROGRESSION.deloadFactor)), why: 'slipping' };
  if (last.feel === 'easy') return { amount: grid(current) + 2 * range.step, why: 'easy' };
  if (last.value >= current && window.filter((d) => d.value >= current).length >= 2) return { amount: grid(current) + range.step, why: 'twice' };
  // 'best': the last time fell short of what was already shown, so the target is simply that again.
  return { amount: grid(current), why: grid(current) > last.value ? 'best' : 'confirm' };
}

/* ---------- dumbbells ---------- */

type Heft = 'light' | 'medium' | 'heavy';
/** 'pair': one in each hand. 'one': one held with both hands. 'side': one hand after the other. */
interface Grip {
  grip: 'pair' | 'one' | 'side';
  heft: Heft;
  /** With only one dumbbell: hold it with both hands instead of changing sides. */
  hold?: boolean;
}

const GRIPS: Partial<Record<ExerciseId, Grip>> = {
  db_curl: { grip: 'pair', heft: 'medium' },
  db_hammer_curl: { grip: 'pair', heft: 'medium' },
  db_concentration_curl: { grip: 'side', heft: 'medium' },
  db_triceps_extension: { grip: 'one', heft: 'medium' },
  db_lateral_raise: { grip: 'pair', heft: 'light' },
  db_front_raise: { grip: 'pair', heft: 'light' },
  db_rear_fly: { grip: 'pair', heft: 'light' },
  db_shoulder_press: { grip: 'pair', heft: 'medium' },
  db_floor_press: { grip: 'pair', heft: 'medium' },
  db_row: { grip: 'side', heft: 'heavy' },
  db_shrug: { grip: 'pair', heft: 'heavy', hold: true },
  db_rdl: { grip: 'pair', heft: 'heavy', hold: true },
  db_goblet_squat: { grip: 'one', heft: 'heavy' },
  db_lunge: { grip: 'pair', heft: 'heavy', hold: true },
  db_split_squat: { grip: 'pair', heft: 'heavy', hold: true },
  db_calf_raise: { grip: 'pair', heft: 'heavy', hold: true },
  db_russian_twist: { grip: 'one', heft: 'medium' },
  situp_weighted: { grip: 'one', heft: 'medium' },
  deadbug_weight: { grip: 'one', heft: 'medium' },
};

/** Where to begin, and the most one dumbbell may weigh for a young person. */
const HEFT: Record<Heft, { start: number; youngMax: number }> = {
  light: { start: 2, youngMax: 4 },
  medium: { start: 3, youngMax: 8 },
  heavy: { start: 5, youngMax: 12 },
};

export interface LoadStep {
  kg: number;
  count: 1 | 2;
  /** One dumbbell for a two-arm exercise: the repetitions count per side. */
  alternate: boolean;
}

export const usesDumbbells = (id: ExerciseId) => !!exercise(id)?.needs?.includes('dumbbells');

/** Every weight this exercise can be done with, lightest first. */
export function loadSteps(id: ExerciseId, inventory: DumbbellInventory | undefined, young: boolean): LoadStep[] {
  if (!usesDumbbells(id)) return [];
  const { grip, heft, hold } = GRIPS[id] ?? { grip: 'one', heft: 'medium' as Heft };
  const max = young ? HEFT[heft].youngMax : Infinity;
  const both = new Set(grip === 'pair' ? twoArmLoads(inventory) : []);
  return oneArmLoads(inventory)
    .filter((kg) => kg <= max)
    .map((kg) => {
      const count: 1 | 2 = both.has(kg) ? 2 : 1;
      return { kg, count, alternate: grip === 'pair' && count === 1 && !hold };
    });
}

function startStep(id: ExerciseId, steps: LoadStep[]): number {
  const start = HEFT[GRIPS[id]?.heft ?? 'medium'].start;
  const under = steps.map((s, i) => ({ s, i })).filter(({ s }) => s.kg <= start);
  // A pair is nicer to start with than changing sides.
  return (under.filter(({ s }) => s.count === 2).pop() ?? under.pop())?.i ?? 0;
}

/** A jump to the next weight that is not too big. Later, with many clean repetitions, a bigger one is fine. */
export const jumpOk = (from: number, to: number, ready: boolean) => to - from <= Math.max(1, from * 0.4) || (ready && (to <= from * 1.75 || to - from <= 2));

/* ---------- targets ---------- */

export interface Context {
  today: DayKey;
  histories: ReadonlyMap<string, Done[]>;
  equipment: readonly Equipment[];
  inventory?: DumbbellInventory;
  /** Under 18: weights stay moderate. */
  young: boolean;
}

export interface Target {
  exerciseId: ExerciseId;
  amount: number;
  load?: LoadStep;
  extraSets: number;
  why: Why;
  /** Compared with the last time. */
  change: 'new' | 'up' | 'down' | 'same';
  last?: { exerciseId: ExerciseId; amount: number; kg?: number };
  /** Amount before capping; above the range means ready for more. */
  raw: number;
}

/** Harder or easier than the last time. A new weight says it, whatever the repetitions do. */
export function changeOf(amount: number, extraSets: number, load: LoadStep | undefined, last: Target['last']): Target['change'] {
  if (!last) return 'new';
  const kgChange = load && last.kg !== undefined ? load.kg - last.kg : 0;
  if (Math.abs(kgChange) > 0.01) return kgChange > 0 ? 'up' : 'down';
  if (extraSets || amount > last.amount) return 'up';
  return amount < last.amount ? 'down' : 'same';
}

export function targetFor(id: ExerciseId, ctx: Context, base?: number, cap?: number): Target {
  const range = rangeOf(id);
  const all = ctx.histories.get(id) ?? [];
  const steps = loadSteps(id, ctx.inventory, ctx.young);
  // With dumbbells only the workouts with a known weight count: sets without one (single practice,
  // or from before the dumbbells were entered) say nothing about how heavy it may be.
  const history = steps.length ? all.filter((d) => d.kg !== undefined) : all;
  const last = history[history.length - 1];
  let { amount, why } = nextAmount(history, range, ctx.today, base);
  const raw = amount;
  let extraSets = 0;
  let load: LoadStep | undefined;

  if (steps.length) {
    const lastKg = last?.kg;
    let at = lastKg === undefined ? startStep(id, steps) : Math.max(0, steps.filter((s) => s.kg <= lastKg + 0.01).length - 1);
    if (lastKg !== undefined) {
      const next = steps[at + 1];
      if (Math.abs(steps[at]!.kg - lastKg) > 0.01) {
        // The dumbbells changed: fit the repetitions to the weight that is there now.
        amount = steps[at]!.kg > lastKg ? range.lo : Math.min(range.hi, Math.max(range.lo, amount));
        why = 'gear';
      } else if (amount > range.hi && next && jumpOk(steps[at]!.kg, next.kg, amount > range.hi + 3)) {
        at++;
        amount = range.lo;
        why = 'heavier';
      } else if (amount > range.max) {
        amount = range.max;
        if (last!.value >= range.max) [extraSets, why] = [1, 'sets'];
      } else if (at > 0 && last!.value < range.lo && (why === 'hard' || last!.value < range.lo - 3)) {
        at--;
        amount = range.lo;
        why = 'lighter';
      } else if (at > 0 && why === 'break' && diffDays(last!.day, ctx.today) > PROGRESSION.longBreakDays) {
        at--;
      }
    }
    load = steps[at];
  } else {
    amount = Math.min(amount, cap ?? range.max);
  }

  const before = last && { exerciseId: id, amount: last.value, kg: last.kg };
  return { exerciseId: id, amount, load, extraSets, why, change: changeOf(amount, extraSets, load, before), raw, last: before };
}

/** Whether this exercise can be done with what is there. */
export function usable(id: ExerciseId, ctx: Pick<Context, 'equipment' | 'inventory' | 'young'>): boolean {
  const ex = exercise(id);
  if (!ex || !isAvailable(ex, ctx.equipment)) return false;
  // Nothing entered yet: allowed, only without a suggested weight.
  if (!usesDumbbells(id) || !oneArmLoads(ctx.inventory).length) return true;
  return loadSteps(id, ctx.inventory, ctx.young).length > 0;
}

/**
 * A row of variations from easy to hard. Picks where the person stands and moves one rung up once the
 * top of the range is reached, or one down when it was clearly too much.
 */
export function climb(rungs: readonly ExerciseId[], ctx: Context, options: { start?: number; allowed?: (id: ExerciseId) => boolean } = {}): Target | undefined {
  const open = rungs.filter((id) => usable(id, ctx));
  if (!open.length) return undefined;
  const allowed = options.allowed ?? (() => true);
  const lastOf = (id: ExerciseId) => {
    const list = ctx.histories.get(id);
    return list?.[list.length - 1];
  };

  let at: number | undefined;
  /** The harder variation that was just too much. */
  let tooMuch: ExerciseId | undefined;
  for (let i = open.length - 1; i >= 0 && at === undefined; i--) {
    const last = lastOf(open[i]!);
    if (!last || diffDays(last.day, ctx.today) > PROGRESSION.memoryDays) continue;
    const enough = last.value >= rangeOf(open[i]!).lo * 0.8;
    at = enough ? i : Math.max(0, i - 1);
    if (!enough && i > 0) tooMuch = open[i];
  }
  if (at === undefined) {
    at = Math.min(options.start ?? 0, open.length - 1);
    while (at > 0 && !allowed(open[at]!)) at--;
  }

  const id = open[at]!;
  const here = targetFor(id, ctx);
  const last = lastOf(id);
  const range = rangeOf(id);

  // Coming down from there: say so, instead of presenting the easier one as something new.
  const failed = tooMuch ? lastOf(tooMuch) : undefined;
  if (tooMuch && failed && (!last || last.at < failed.at)) {
    return { ...here, why: 'easier', change: 'down', last: { exerciseId: tooMuch, amount: failed.value } };
  }

  if (last?.feel === 'hard' && last.value < range.lo && at > 0 && !here.load) {
    const below = targetFor(open[at - 1]!, ctx);
    return { ...below, why: 'easier', change: 'down', last: { exerciseId: id, amount: last.value } };
  }

  const up = open[at + 1];
  if (up && last && !here.load && here.raw > range.hi && allowed(up)) {
    const tried = lastOf(up);
    // Tried it just now and it was too much: wait two weeks.
    if (!tried || tried.value >= rangeOf(up).lo * 0.8 || diffDays(tried.day, ctx.today) > 14) {
      const above = targetFor(up, ctx);
      return { ...above, amount: rangeOf(up).lo, why: 'variant', change: 'up', last: { exerciseId: id, amount: last.value } };
    }
  }
  return here;
}
