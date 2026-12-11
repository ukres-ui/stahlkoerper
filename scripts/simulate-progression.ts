/** Checks how the training grows: amounts, weights, variations, programs, focus week and weak spots. Run: npm run simulate:progression */
import { addDays } from '../src/domain/dates';
import { exercise, type ExerciseId } from '../src/domain/exercises';
import { climb, doneHistory, jumpOk, rangeOf, targetFor, usable, type Context, type Done } from '../src/domain/progression';
import { adaptWorkout, buildProgram, coreDays, focusWorkout, levelNews, sixpackLevel, sixpackShape, sixpackWorkout, type StrengthFocus } from '../src/domain/programs';
import { focusWeek, type PlannedDay } from '../src/domain/schedule';
import type { DayKey, DayPlanType, DumbbellInventory, Equipment, Feel, SetLog, WorkoutSession } from '../src/domain/types';
import { weakSpots } from '../src/ui/muscles/weak';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== '' ? `  (${JSON.stringify(detail)})` : ''}`);
};

const START = '2026-03-02' as DayKey; // a Monday
const day = (n: number) => addDays(START, n);
const home: DumbbellInventory = {
  fixed: [{ kg: 2, pair: true }],
  sets: [{ handleKg: 1, handles: 1, plates: [{ kg: 1, count: 2 }, { kg: 2, count: 2 }] }],
};

/** History from values, one workout every two days. */
const done = (values: number[], extra: Partial<Done> = {}): Done[] =>
  values.map((value, i) => ({ day: day(i * 2), at: i, value, sets: 3, ...extra }));

const ctx = (histories: [ExerciseId, Done[]][] = [], patch: Partial<Context> = {}): Context => ({
  today: day(20),
  histories: new Map(histories),
  equipment: ['mat', 'dumbbells'],
  inventory: home,
  young: true,
  ...patch,
});
/** Today is two days after the last entry. */
const after = (id: ExerciseId, list: Done[], patch: Partial<Context> = {}) => ctx([[id, list]], { today: addDays(list[list.length - 1]!.day, 2), ...patch });
const next = (id: ExerciseId, list: Done[], patch: Partial<Context> = {}) => targetFor(id, after(id, list, patch));

/* ---------- amounts ---------- */
check('first time: start of the range', next('crunch', done([1])).why !== 'start' && targetFor('crunch', ctx()).amount === rangeOf('crunch').lo && targetFor('crunch', ctx()).change === 'new');
check('once reached: the same again', next('crunch', done([12])).amount === 12);
check('twice reached: one repetition more', next('crunch', done([12, 12])).amount === 13 && next('crunch', done([12, 12])).change === 'up');
check('holds grow in steps of 5 seconds', next('plank', done([30, 30])).amount === 35);
check('too easy: two steps at once', next('plank', done([30], { feel: 'easy' })).amount === 40);
check('too hard: one step back', next('plank', done([30, 30], { feel: 'hard' })).amount === 25);
check('after three weeks off: lighter', next('crunch', done([18, 18]), { today: day(25) }).amount === 15);
check('after two months off: lighter still', next('crunch', done([18, 18]), { today: day(80) }).amount === 12);
const slip = next('crunch', done([18, 18, 18, 15, 15, 15]));
check('slipping numbers: step back to recover', slip.why === 'slipping' && slip.amount === 12, slip);
check('the step back does not repeat itself', next('crunch', done([18, 18, 18, 15, 15, 15, 12])).why !== 'slipping');
check('a weak day does not ask less at once', next('crunch', done([16, 16, 12])).amount === 16);
check('never beyond the top of the range', next('plank', done([200, 200])).amount === rangeOf('plank').max);
check('a start far below the range is respected', next('crunch', done([4], { feel: 'hard' })).amount <= 4);
{
  // A year of reaching every target: always small steps, never past the limit.
  let list = done([10]);
  let jumps = 0;
  for (let i = 0; i < 60; i++) {
    const t = next('crunch', list);
    if (t.amount - list[list.length - 1]!.value > 1) jumps++;
    list = [...list, { day: addDays(list[list.length - 1]!.day, 2), at: i + 1, value: t.amount, sets: 3 }];
  }
  check('repeated success climbs one repetition at a time', jumps === 0 && list[list.length - 1]!.value === rangeOf('crunch').max, list[list.length - 1]!.value);
}

/* ---------- weights ---------- */
const first = targetFor('db_curl', ctx());
check('curls start with the 2 kg pair', first.load?.kg === 2 && first.load.count === 2 && first.amount === 8, first.load);
const heavier = next('db_curl', done([15, 15], { kg: 2 }));
check('top of the range: next weight, reps back down', heavier.load?.kg === 3 && heavier.amount === 8 && heavier.why === 'heavier', heavier);
check('3 kg exists once: one side after the other', heavier.load?.count === 1 && heavier.load.alternate);
check('3 to 5 kg is too big a jump at 15', next('db_curl', done([15, 15], { kg: 3 })).load?.kg === 3);
const ready = next('db_curl', done([19, 19], { kg: 3 }));
check('after many clean repetitions it is fine', ready.load?.kg === 5 && ready.amount === 8, ready);
check('the jump rule', jumpOk(2, 3, false) && jumpOk(5, 7, false) && !jumpOk(3, 5, false) && !jumpOk(2, 5, true));
const lighter = next('db_curl', done([4], { kg: 3 }));
check('far below the range on a new weight: back down', lighter.load?.kg === 2, lighter);
const topped = next('db_row', done([20, 20], { kg: 7 }));
check('nothing heavier left: one set more', topped.extraSets === 1 && topped.load?.kg === 7, topped);
check('a break takes one weight off', next('db_row', done([10, 10], { kg: 5 }), { today: day(90) }).load?.kg === 3);
check('light raises stay light', targetFor('db_lateral_raise', ctx()).load!.kg <= 2);
const big: DumbbellInventory = { fixed: [{ kg: 10, pair: true }], sets: [] };
check('too heavy for a young person: not offered', !usable('db_lateral_raise', { equipment: ['dumbbells'], inventory: big, young: true }) && usable('db_lateral_raise', { equipment: ['dumbbells'], inventory: big, young: false }));
check('dumbbells ticked but not entered: exercise without a weight', usable('db_curl', { equipment: ['dumbbells'], inventory: undefined, young: true }) && !targetFor('db_curl', ctx([], { inventory: undefined })).load);

const unweighted = next('db_curl', done([14, 14]));
check('sets without a weight do not set one: start gently, no talk of "less"', unweighted.load?.kg === 2 && unweighted.amount === 8 && unweighted.change === 'new', unweighted);
const mixed = ctx([['db_curl', [...done([15, 15], { kg: 2 }), { day: day(5), at: 9, value: 6, sets: 1 }]]], { today: day(7) });
check('a single practice set without weight leaves the weighted progress alone', targetFor('db_curl', mixed).load?.kg === 3);
const lost = targetFor('db_row', after('db_row', done([12, 12], { kg: 7 }), { inventory: { fixed: [{ kg: 2, pair: true }], sets: [] } }));
check('other dumbbells than last time: the weight that is there, and why', lost.load?.kg === 2 && lost.why === 'gear' && lost.change === 'down', lost);
const only = targetFor('db_curl', after('db_curl', done([15, 15], { kg: 2 }), { inventory: { fixed: [{ kg: 5, pair: true }], sets: [] } }));
check('only heavier ones left: back to few repetitions', only.load?.kg === 5 && only.amount === 8 && only.why === 'gear', only);
const short = next('crunch', done([15, 15, 9]));
check('after a short day the best of late is asked again, and said so', short.amount === 15 && short.why === 'best', short);

/* ---------- variations ---------- */
const PLANKS: ExerciseId[] = ['plank_knee', 'plank', 'plank_reach'];
const up = climb(PLANKS, after('plank_knee', done([45, 45])));
check('top of a variation: the next harder one', up?.exerciseId === 'plank' && up.why === 'variant' && up.amount === 20, up);
const back = climb(PLANKS, after('plank', done([10], { feel: 'hard' })));
check('clearly too hard: the easier one again, and called that', back?.exerciseId === 'plank_knee' && back.why === 'easier' && back.change === 'down', back);
check('no history: the given start', climb(PLANKS, ctx(), { start: 1 })?.exerciseId === 'plank');
const bar: Equipment[] = ['mat', 'pullup_bar'];
const PULL: ExerciseId[] = ['dead_hang', 'pullup_negative', 'chinup', 'pullup'];
check('pulling starts with hanging', climb(PULL, ctx([], { equipment: bar }))?.exerciseId === 'dead_hang');
check('30 seconds hanging: slow lowering', climb(PULL, after('dead_hang', done([30, 30]), { equipment: bar }))?.exerciseId === 'pullup_negative');
check('without a bar there is no pulling there', climb(PULL, ctx()) === undefined);

/* ---------- history ---------- */
const row = (id: string, at: number) => ({ id, createdAt: at, updatedAt: at, at });
const sets: SetLog[] = [
  { ...row('a', 1), day: START, sessionId: 's', exerciseId: 'crunch', reps: 20, validReps: 12, source: 'camera' },
  { ...row('b', 2), day: START, sessionId: 's', exerciseId: 'crunch', reps: 14, source: 'player' },
  { ...row('c', 3), day: START, sessionId: 's', exerciseId: 'crunch', reps: 30, source: 'player' },
];
const session = (id: string, d: DayKey, templateId: string, feel?: Feel): WorkoutSession => ({ id, createdAt: 0, updatedAt: 0, day: d, startedAt: 0, endedAt: 1, templateId, title: 'x', activeSeconds: 600, kcal: 50, completed: true, feel });
const history = doneHistory(sets, [session('s', START, 'core-six', 'hard')]).get('crunch')!;
check('one entry per workout: the typical set, camera counts as seen, with the feedback', history.length === 1 && history[0]!.value === 14 && history[0]!.sets === 3 && history[0]!.feel === 'hard', history);

/* ---------- programs ---------- */
check('sixpack levels: four core days each, capped', sixpackLevel(0, 0).level === 1 && sixpackLevel(4, 0).level === 2 && sixpackLevel(500, 0).level === 12 && sixpackLevel(0, 95).level === 3);
check('higher levels: more exercises, more rounds, shorter pauses', sixpackShape(1).exercises < sixpackShape(7).exercises && sixpackShape(1).laps < sixpackShape(4).laps && sixpackShape(7).rest < sixpackShape(1).rest);
check('core days count once each', coreDays([session('1', day(0), 'core-six'), session('2', day(0), 'core-prog-core1-5'), session('3', day(1), 'body-1')]) === 1);

const everything: Equipment[] = ['mat', 'dumbbells', 'pullup_bar', 'chair'];
for (const [name, equipment] of [['nothing', []], ['everything', everything]] as [string, Equipment[]][]) {
  for (const days of [0, 1, 2, 20, 44]) {
    const built = sixpackWorkout(ctx([], { equipment }), days, 0);
    const ids = built.workout.steps.map((s) => s.exerciseId);
    const fine = built.workout.steps.every((s) => (exercise(s.exerciseId)?.needs ?? []).every((n) => equipment.includes(n)) && (s.reps ?? s.seconds ?? 0) > 0);
    const wanted = sixpackShape(sixpackLevel(days, 0).level).exercises;
    check(`sixpack, ${name}, day ${days}: ${built.targets.length} exercises, all possible`, fine && built.targets.length >= wanted - 1 && new Set(ids).size === built.targets.length && built.workout.templateId.startsWith('core'), built.targets.map((t) => t.exerciseId));
  }
}
const focuses: StrengthFocus[] = ['arms', 'back', 'legs', 'shoulders', 'chest'];
for (const focus of focuses) {
  for (const [name, equipment] of [['nothing', []], ['everything', everything]] as [string, Equipment[]][]) {
    const built = focusWorkout(focus, ctx([], { equipment }), [], 12);
    const fine = built.workout.steps.every((s) => (exercise(s.exerciseId)?.needs ?? []).every((n) => equipment.includes(n)));
    check(`focus ${focus}, ${name}`, fine && built.targets.length >= 3 && built.workout.templateId === `body-focus-${focus}`, built.targets.map((t) => t.exerciseId));
  }
}
const arms = focusWorkout('arms', ctx([], { equipment: everything }), [], 12);
check('the arm workout suggests weights', arms.workout.steps.filter((s) => s.exerciseId === 'db_curl').every((s) => s.load?.kg === 2));

const program = buildProgram('core2-10')!;
const plankOf = (steps: typeof program.steps) => steps.find((s) => s.exerciseId === 'plank')!.seconds!;
const base = plankOf(program.steps);
const fresh = adaptWorkout(program, ctx());
check('a program without history stays as written', plankOf(fresh.workout.steps) === base);
const grown = adaptWorkout(program, after('plank', done([base, base])));
check('the same program grows after two good workouts', plankOf(grown.workout.steps) === base + 5, [base, plankOf(grown.workout.steps)]);
check('same exercises in the same order', grown.workout.steps.map((s) => s.exerciseId).join() === program.steps.map((s) => s.exerciseId).join());
const push = buildProgram('push2-10')!;
const pushSteps = adaptWorkout(push, after('pushup_std', done([30, 30]))).workout.steps.filter((s) => s.exerciseId === 'pushup_std');
check('push-ups keep their own rules', pushSteps.every((s) => s.reps === push.steps.find((o) => o.exerciseId === 'pushup_std')!.reps));

{
  // Nothing heavier at home: the adapted program really gets the extra set it talks about.
  const rows = { templateId: 'body-2', kind: 'body' as const, steps: [{ exerciseId: 'db_row' as ExerciseId, reps: 12, restAfter: 40, phase: 'main' as const }, { exerciseId: 'superman' as ExerciseId, reps: 12, restAfter: 0, phase: 'main' as const }] };
  const adapted = adaptWorkout(rows, after('db_row', done([20, 20], { kg: 7 })));
  const added = adapted.workout.steps.filter((s) => s.exerciseId === 'db_row');
  check('an extra set is added right after the exercise', added.length === 2 && added[0]!.restAfter > 0 && adapted.workout.steps[2]!.exerciseId === 'superman', adapted.workout.steps.map((s) => s.exerciseId));
}
const kit = { equipment: everything, inventory: home, young: true };
check('every level up to 7 brings something new', [2, 3, 4, 5, 6, 7].every((n) => Object.values(levelNews(n, kit)).some((v) => (Array.isArray(v) ? v.length : v))));
check('nothing is announced that cannot be done at home', levelNews(6, { equipment: ['mat'], young: true }).unlocked.length === 0);

/* ---------- focus week ---------- */
const week = (types: DayPlanType[]): PlannedDay[] => types.map((type, i) => ({ day: day(i), type, manual: false, vacation: false }));
const plan = week(['push', 'rest', 'core', 'rest', 'push', 'body', 'rest']);
const laid = focusWeek(plan, ['arms', 'back']);
check('focus takes the open days, push days stay', laid.every((d, i) => d.type === plan[i]!.type) && laid.filter((d) => d.focus && !d.extra).length === 2 && !laid[0]!.extra && !laid[1]!.focus);
const tight = focusWeek(week(['push', 'rest', 'push', 'rest', 'core', 'rest', 'rest']), ['sixpack', 'back']);
check('what finds no day comes after push-ups', tight.filter((d) => d.focus === 'sixpack').length >= 1 && tight.some((d) => d.focus === 'back') && tight.filter((d) => d.extra).every((d) => d.type === 'push'), tight);
check('no focus, no change', focusWeek(plan, []).every((d) => !d.focus));

/* ---------- weak spots ---------- */
const trained = (ids: ExerciseId[], days: number[]): SetLog[] =>
  days.flatMap((d) => ids.flatMap((id) => Array.from({ length: 3 }, (_, i) => ({ ...row(`${id}-${d}-${i}`, d), day: day(d), exerciseId: id, reps: 10, source: 'player' as const }))));
check('too little to judge', weakSpots(trained(['pushup_std'], [1]), new Set(), day(20)) === undefined);
const spots = weakSpots(trained(['pushup_std', 'plank'], [10, 14, 18]), new Set(), day(20))!;
check('never trained legs show up', spots.some((s) => s.group === 'legs' && !s.last) && spots.every((s) => s.group !== 'chest' && s.group !== 'sixpack'), spots.map((s) => s.group));
check('balanced training has no weak spot', weakSpots(trained(['pushup_std', 'plank', 'squat', 'towel_row', 'db_curl'], [10, 14, 18]), new Set(), day(20))!.length === 0);

console.log(failed ? `\n${failed} check(s) failed` : '\nall progression checks passed');
if (failed) process.exit(1);
