/**
 * Checks the week, month and year reports against synthetic data: period bounds, totals against the raw rows,
 * comparisons across year boundaries, empty periods and the rule based highlight sentences.
 * Run: npm run simulate:report
 */
import { addDays, diffDays, toDayKey, weekday, weekStart } from '../src/domain/dates';
import { computeDerived } from '../src/domain/derived';
import { BADGES, badgeXp, isUnlocked } from '../src/domain/badges';
import { levelOf } from '../src/domain/level';
import {
  buildReport,
  isoWeekOf,
  periodDays,
  periodOf,
  prepareReport,
  REPORT_RULES,
  shiftPeriod,
  type CompareKey,
  type PeriodKind,
  type Report,
} from '../src/domain/report';
import type {
  AppData,
  BodyMetric,
  CardioLog,
  DayKey,
  FoodEntry,
  SetLog,
  WaterLog,
  WorkoutSession,
} from '../src/domain/types';
import { defaultPlan, defaultProfile } from '../src/data/defaults';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

// ---------------------------------------------------------------------------------------------------------------
// Builders for raw rows with the real types

let uid = 0;
const at = (day: DayKey, hour = 12) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, hour).getTime();
};
const base = (day: DayKey, hour = 12) => ({ id: `r${++uid}`, createdAt: at(day, hour), updatedAt: at(day, hour) });

const pushSet = (day: DayKey, reps: number, extra: Partial<SetLog> = {}): SetLog => ({
  ...base(day),
  day,
  at: at(day) + uid,
  exerciseId: 'pushup_std',
  reps,
  source: 'tap',
  ...extra,
});
const session = (day: DayKey, seconds: number, extra: Partial<WorkoutSession> = {}): WorkoutSession => ({
  ...base(day, 17),
  day,
  startedAt: at(day, 17),
  endedAt: at(day, 17) + seconds * 1000,
  templateId: 'push',
  title: 'Push',
  activeSeconds: seconds,
  kcal: Math.round((seconds / 60) * 6),
  completed: true,
  ...extra,
});
const cardio = (day: DayKey, meters: number, seconds: number, extra: Partial<CardioLog> = {}): CardioLog => ({
  ...base(day, 8),
  day,
  startedAt: at(day, 8),
  endedAt: at(day, 8) + seconds * 1000,
  kind: 'run',
  distanceM: meters,
  movingSeconds: seconds,
  kcal: Math.round((seconds / 60) * 10),
  source: 'manual',
  ...extra,
});
const food = (day: DayKey, kcal: number, protein: number, grams = 100): FoodEntry => ({
  ...base(day, 13),
  day,
  at: at(day, 13),
  foodId: 'f1',
  grams,
  meal: 'lunch',
  snapshot: { kcal, protein, carbs: 0, fat: 0 },
  name: 'Testessen',
});
const water = (day: DayKey, ml: number): WaterLog => ({ ...base(day), day, ml });
const weigh = (day: DayKey, weightKg: number, hour = 7): BodyMetric => ({ ...base(day, hour), day, weightKg });

function emptyData(programStart: DayKey, overrides: Partial<AppData['profile']> = {}): AppData {
  const plan = defaultPlan([0, 2, 4]);
  plan.programStart = programStart;
  plan.trainingDaysHistory = [{ from: programStart, days: [0, 2, 4] }];
  return {
    profile: {
      ...defaultProfile(),
      name: 'Test',
      weightKg: 80,
      heightCm: 180,
      birthYear: 1990,
      sex: 'm',
      onboardedAt: 1,
      ...overrides,
    },
    plan,
    sets: [],
    sessions: [],
    cardio: [],
    food: [],
    body: [],
    water: [],
    checkins: [],
    flags: {},
  };
}

/** Mon/Wed/Fri push sessions, Saturday run, food on six days, water every day, weight on Sundays. */
function baseScenario(start: DayKey, end: DayKey, tweak: (day: DayKey, week: number) => boolean = () => true): AppData {
  const data = emptyData(start);
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const week = Math.floor(diffDays(start, day) / 7);
    if (!tweak(day, week)) continue;
    const wd = weekday(day);
    if (wd === 0 || wd === 2 || wd === 4) {
      data.sessions.push(session(day, 1800 + wd * 60));
      data.sets.push(pushSet(day, 12 + week), pushSet(day, 10));
    }
    if (wd === 5) data.cardio.push(cardio(day, 5000, 1800, { bestKmSec: 330 + week }));
    if (wd !== 6) {
      data.food.push(food(day, 1000, 50), food(day, 1000, 50));
    }
    data.water.push(water(day, 2000));
    if (wd === 6) data.body.push(weigh(day, 82 - 0.1 * week));
  }
  return data;
}

// ---------------------------------------------------------------------------------------------------------------
// Generic helpers

function scanNumbers(value: unknown, path = 'report'): string[] {
  const bad: string[] = [];
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) bad.push(path);
  } else if (typeof value === 'string') {
    if (/NaN|undefined|Infinity|\[object/.test(value)) bad.push(`${path}="${value}"`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => bad.push(...scanNumbers(v, `${path}[${i}]`)));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) bad.push(...scanNumbers(v, `${path}.${k}`));
  }
  return bad;
}

const inRange = (day: DayKey, from: DayKey, to: DayKey) => day >= from && day <= to;
const rowsIn = <T extends { day: DayKey }>(rows: T[], from: DayKey, to: DayKey) =>
  rows.filter((r) => inRange(r.day, from, to));
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

const TODAY = '2026-12-09'; // a Wednesday

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Period bounds');

{
  let allMonday = true;
  let allSunday = true;
  let all7 = true;
  for (let i = 0; i < 400; i++) {
    const day = addDays('2025-12-01', i);
    const p = periodOf('week', day);
    if (weekday(p.start) !== 0) allMonday = false;
    if (weekday(p.end) !== 6) allSunday = false;
    if (periodDays(p) !== 7 || day < p.start || day > p.end) all7 = false;
  }
  check('week starts on Monday and ends on Sunday for 400 days in a row', allMonday && allSunday && all7);
  check(
    'Sunday belongs to the week that started six days before',
    periodOf('week', '2026-12-13').start === '2026-12-07',
  );
  check('Monday starts a new week', periodOf('week', '2026-12-14').start === '2026-12-14');
}

{
  const len = (kind: PeriodKind, day: DayKey) => periodDays(periodOf(kind, day));
  check('January has 31 days', len('month', '2026-01-17') === 31);
  check('April has 30 days', len('month', '2026-04-30') === 30);
  check(
    'December has 31 days and ends on the 31st',
    len('month', '2026-12-01') === 31 && periodOf('month', '2026-12-01').end === '2026-12-31',
  );
  check('February 2025 has 28 days', len('month', '2025-02-10') === 28);
  check(
    'February 2024 has 29 days (leap year)',
    len('month', '2024-02-10') === 29 && periodOf('month', '2024-02-10').end === '2024-02-29',
  );
  check('February 2000 has 29 days (divisible by 400)', len('month', '2000-02-01') === 29);
  check('February 2100 has 28 days (divisible by 100, not 400)', len('month', '2100-02-01') === 28);
  check(
    'year 2026 has 365 days, year 2024 has 366',
    len('year', '2026-06-01') === 365 && len('year', '2024-06-01') === 366,
  );
  check('a month always starts on the 1st', periodOf('month', '2026-08-31').start === '2026-08-01');
}

{
  const month = (key: DayKey, n: number) => shiftPeriod({ kind: 'month', start: key }, n).start;
  check('month -1 across the year boundary', month('2026-01-01', -1) === '2025-12-01');
  check('month +1 across the year boundary', month('2026-12-01', 1) === '2027-01-01');
  check(
    'month -12 and +12 keep the month',
    month('2026-03-01', -12) === '2025-03-01' && month('2026-03-01', 12) === '2027-03-01',
  );
  check('month -25 reaches Feb 2024', month('2026-03-01', -25) === '2024-02-01');
  check('shift works from any day of the month', month('2026-01-20', -1) === '2025-12-01');
  const week = (key: DayKey, n: number) => shiftPeriod({ kind: 'week', start: key }, n).start;
  check('week +1 across the year boundary', week('2026-12-28', 1) === '2027-01-04');
  check(
    'week -1 from a week that holds January 1st',
    week('2026-12-29', -1) === '2026-12-21' && week('2027-01-01', -1) === '2026-12-21',
  );
  check('year shift', shiftPeriod({ kind: 'year', start: '2026-05-05' }, -1).start === '2025-01-01');
  check('week -1 then +1 is the same week', week(week('2026-03-04', -1), 1) === weekStart('2026-03-04'));
}

{
  const w = (day: DayKey) => isoWeekOf(day);
  check('ISO week of 2026-12-31 is 53 of 2026', w('2026-12-31').week === 53 && w('2026-12-31').year === 2026);
  check(
    'ISO week of 2027-01-01 still belongs to week 53 of 2026',
    w('2027-01-01').week === 53 && w('2027-01-01').year === 2026,
  );
  check('ISO week of 2024-12-30 is week 1 of 2025', w('2024-12-30').week === 1 && w('2024-12-30').year === 2025);
  check('ISO week of 2026-01-05 is week 2', w('2026-01-05').week === 2);
  check('ISO week of 2026-12-09 is week 50', w('2026-12-09').week === 50);
}

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Totals against the raw rows');

const main = baseScenario('2026-09-07', TODAY);
const mainCtx = prepareReport(main, TODAY);
const mainBefore = JSON.stringify(main);

for (const [kind, anyDay] of [
  ['week', '2026-11-25'],
  ['week', '2026-12-09'],
  ['month', '2026-11-15'],
  ['month', '2026-12-01'],
  ['year', '2026-07-01'],
] as [PeriodKind, DayKey][]) {
  const r = buildReport(main, { kind, start: anyDay }, TODAY, mainCtx);
  const upTo = r.end < TODAY ? r.end : TODAY;
  const name = `${kind} ${r.start}`;
  const sets = rowsIn(main.sets, r.start, upTo);
  const sessions = rowsIn(main.sessions, r.start, upTo);
  const cardios = rowsIn(main.cardio, r.start, upTo);
  const foods = rowsIn(main.food, r.start, upTo);
  const waters = rowsIn(main.water, r.start, upTo);
  const trainedDays = new Set([...sets, ...sessions, ...cardios].map((x) => x.day));
  const foodDays = new Set(foods.map((f) => f.day));
  const waterDays = new Set(waters.map((w) => w.day));
  const seconds = sum(sessions.map((s) => s.activeSeconds)) + sum(cardios.map((c) => c.movingSeconds));

  check(
    `${name}: push-up total equals the sum of the sets`,
    r.training.pushups === sum(sets.map((s) => s.reps ?? 0)),
    `${r.training.pushups}`,
  );
  check(
    `${name}: best set equals the highest set`,
    r.training.bestSet === Math.max(0, ...sets.map((s) => s.reps ?? 0)),
  );
  check(`${name}: sessions equal the session rows`, r.training.sessions === sessions.length);
  check(
    `${name}: active seconds and minutes`,
    r.training.activeSeconds === seconds && r.training.activeMinutes === Math.round(seconds / 60),
  );
  check(
    `${name}: kcal burned`,
    r.training.kcal === Math.round(sum(sessions.map((s) => s.kcal)) + sum(cardios.map((c) => c.kcal))),
  );
  check(`${name}: training days equal distinct days with entries`, r.training.activeDays === trainedDays.size);
  check(
    `${name}: km equals the sum of distances`,
    near(r.endurance.km, sum(cardios.map((c) => c.distanceM ?? 0)) / 1000),
  );
  check(`${name}: runs are counted`, r.endurance.runs === cardios.filter((c) => c.kind === 'run').length);
  check(`${name}: food days`, r.food?.days === foodDays.size);
  const kcalSum = sum(foods.map((f) => (f.snapshot.kcal * f.grams) / 100));
  check(
    `${name}: average kcal is the sum over logged days`,
    foodDays.size === 0 ? r.food?.avgKcal === null : near(r.food!.avgKcal!, kcalSum / foodDays.size),
  );
  check(
    `${name}: average water`,
    waterDays.size === 0 ? r.water.avgMl === null : near(r.water.avgMl!, sum(waters.map((w) => w.ml)) / waterDays.size),
  );
  check(
    `${name}: series push-ups add up to the total`,
    r.series.reduce((a, p) => a + p.pushups, 0) === r.training.pushups,
  );
  check(
    `${name}: series seconds add up to the total`,
    r.series.reduce((a, p) => a + p.seconds, 0) === r.training.activeSeconds,
  );
  check(
    `${name}: series km add up to the total`,
    near(
      r.series.reduce((a, p) => a + p.km, 0),
      r.endurance.km,
    ),
  );
  const plainXp = sum(
    mainCtx.derived.xp.entries
      .filter((x) => x.reason !== 'badge' && inRange(x.day, r.start, upTo))
      .map((x) => x.amount),
  );
  check(
    `${name}: series xp equals the XP entries of the days`,
    r.series.reduce((a, p) => a + p.xp, 0) === plainXp,
    `${plainXp}`,
  );
  const expectedLength = kind === 'year' ? 12 : periodDays(r);
  check(`${name}: series length is ${expectedLength}`, r.series.length === expectedLength);
  check(`${name}: no NaN or Infinity anywhere`, scanNumbers(r).length === 0, scanNumbers(r).slice(0, 3).join(' '));
  check(`${name}: unfinished period is marked`, r.isCurrent === (r.end >= TODAY && r.start <= TODAY));
}

check('building reports did not change the data', JSON.stringify(main) === mainBefore);
{
  const a = buildReport(main, { kind: 'month', start: '2026-11-01' }, TODAY, mainCtx);
  const b = buildReport(main, { kind: 'month', start: '2026-11-01' }, TODAY);
  check('same data gives the same report with or without a prepared context', same(a, b));
}

// Weekly totals must add up to the month, the month ones to the year.
{
  const weeks: Report[] = [];
  for (let w = periodOf('week', '2026-09-07'); w.start <= TODAY; w = shiftPeriod(w, 1))
    weeks.push(buildReport(main, w, TODAY, mainCtx));
  const total = main.sets.reduce((a, s) => a + (s.reps ?? 0), 0);
  check(
    'all weeks together hold every push-up of the data',
    weeks.reduce((a, r) => a + r.training.pushups, 0) === total,
    `${total}`,
  );
  const months = [
    periodOf('month', '2026-09-01'),
    periodOf('month', '2026-10-01'),
    periodOf('month', '2026-11-01'),
    periodOf('month', '2026-12-01'),
  ];
  check(
    'all months together hold every push-up of the data',
    months.reduce((a, m) => a + buildReport(main, m, TODAY, mainCtx).training.pushups, 0) === total,
  );
  const year = buildReport(main, { kind: 'year', start: '2026-01-01' }, TODAY, mainCtx);
  check('the year holds every push-up too', year.training.pushups === total);
  check(
    'year series has 12 months, months before the data are empty',
    year.series.length === 12 && year.series[0]!.pushups === 0 && year.series[11]!.pushups > 0,
  );
  check(
    'year series marks no month as future before December ends only after today',
    year.series.every((p) => p.future === p.start > TODAY),
  );

  // XP, levels and badges against the app's own numbers (badges stored the moment they are reached).
  const derivedAll = computeDerived(main, [], TODAY);
  const stored = [...derivedAll.fulfilled].map((badgeId) => ({ badgeId, at: at(TODAY) }));
  const real = computeDerived(main, stored, TODAY);
  const xpSum = weeks.reduce((a, r) => a + r.progress.xp, 0);
  check('XP of all weeks equals the total XP of the app', xpSum === real.xp.total, `${xpSum} vs ${real.xp.total}`);
  const countOf = (reason: string) => real.xp.entries.filter((x) => x.reason === reason).length;
  check(
    'daily quests of all weeks equal the quest XP entries',
    weeks.reduce((a, r) => a + r.progress.quests, 0) === countOf('quest'),
    `${countOf('quest')}`,
  );
  check(
    'weekly challenges of all weeks equal the challenge XP entries',
    weeks.reduce((a, r) => a + r.progress.challenges, 0) === countOf('challenge'),
    `${countOf('challenge')}`,
  );
  const last = weeks[weeks.length - 1]!;
  check(
    'level at the end of the current week equals the app level',
    last.progress.levelEnd === real.level.level,
    `${last.progress.levelEnd} vs ${real.level.level}`,
  );
  const yearBadges = year.progress.badges.length;
  check('badges of the year equal the fulfilled badges', yearBadges === derivedAll.fulfilled.size, `${yearBadges}`);
  const badgeXp2 = [...derivedAll.fulfilled].reduce((a, id) => a + badgeXp(BADGES.find((b) => b.id === id)!.tier), 0);
  check('badge XP is part of the year XP', year.progress.xp === derivedAll.xp.total + badgeXp2);
  check('level start of the first data week is level 1', weeks[0]!.progress.levelStart === 1 && levelOf(0) === 1);
  check(
    'badges are listed once over all weeks',
    new Set(weeks.flatMap((r) => r.progress.badges)).size === weeks.reduce((a, r) => a + r.progress.badges.length, 0),
  );
  check(
    'badge replay never claims more than the app unlocks',
    BADGES.filter((b) => isUnlocked(b, real.metrics)).length >= yearBadges,
  );

  // Streak
  const longestAll = Math.max(...weeks.map((r) => r.progress.longestStreak));
  check(
    'longest streak over all weeks equals the app longest streak',
    longestAll === real.streak.longest,
    `${longestAll} vs ${real.streak.longest}`,
  );
  check(
    'current streak at the end of the current week equals the app streak',
    last.progress.currentStreak === real.streak.current,
    `${last.progress.currentStreak} vs ${real.streak.current}`,
  );
}

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Unfinished period ("bisher")');

{
  const w = buildReport(main, { kind: 'week', start: TODAY }, TODAY, mainCtx);
  check('current week: Wednesday means 3 days elapsed', w.elapsed === 3 && w.isCurrent);
  check(
    'current week is compared with Monday to Wednesday of the week before',
    w.previous.partial && w.previous.start === '2026-11-30' && w.previous.compareEnd === '2026-12-02',
  );
  check('the whole week before ends on Sunday 2026-12-06', w.previous.end === '2026-12-06');
  const m = buildReport(main, { kind: 'month', start: TODAY }, TODAY, mainCtx);
  check(
    'current month: 9 days elapsed, compared with 9 days of November',
    m.elapsed === 9 && m.previous.compareEnd === '2026-11-09',
  );
  check(
    'current month holds 31 series points, the future ones are marked',
    m.series.length === 31 && m.series.filter((p) => p.future).length === 22,
  );
  const y = buildReport(main, { kind: 'year', start: TODAY }, TODAY, mainCtx);
  check(
    'current year: compared with the same days of the year before',
    y.previous.compareEnd === addDays('2025-01-01', y.elapsed - 1) && y.elapsed === 343,
    `${y.elapsed}`,
  );
  const done = buildReport(main, { kind: 'week', start: '2026-11-25' }, TODAY, mainCtx);
  check(
    'a finished week is compared with the whole week before',
    !done.previous.partial && done.previous.compareEnd === done.previous.end && !done.isCurrent,
  );
  // Same weekdays only: the partial comparison must not use Thursday to Sunday of the week before.
  const prevHalf = sum(rowsIn(main.sets, '2026-11-30', '2026-12-02').map((s) => s.reps ?? 0));
  check(
    'partial comparison uses only the elapsed days',
    w.compare.pushups.previous === prevHalf,
    `${w.compare.pushups.previous} vs ${prevHalf}`,
  );
  const planned = w.training;
  check(
    'planned days: Monday and Wednesday are planned and done (today is already trained)',
    planned.plannedDays === 2 && planned.plannedDone === 2 && planned.plannedTotal === 3,
  );
}

{
  // Today open: the day is planned but nothing is done yet, so it must not count as missed.
  const open = emptyData('2026-12-01');
  open.sessions.push(session('2026-12-07', 1200));
  open.sets.push(pushSet('2026-12-07', 15));
  const r = buildReport(open, { kind: 'week', start: '2026-12-09' }, '2026-12-09');
  check(
    'an open planned day today is not counted as missed',
    r.training.plannedDays === 1 && r.training.plannedDone === 1,
  );
}

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Previous period and deltas');

{
  // Across the year boundary
  const data = emptyData('2025-11-01');
  for (const [day, reps] of [
    ['2025-12-23', 20],
    ['2025-12-26', 15],
    ['2025-12-29', 18],
    ['2026-01-02', 22],
    ['2026-01-05', 25],
  ] as [DayKey, number][]) {
    data.sets.push(pushSet(day, reps));
    data.sessions.push(session(day, 1200));
  }
  for (const day of ['2025-12-05', '2025-12-31', '2026-01-31', '2026-02-02']) data.sets.push(pushSet(day, 10));
  const t = '2026-02-10';
  const ctx = prepareReport(data, t);

  const crossWeek = buildReport(data, { kind: 'week', start: '2026-01-01' }, t, ctx);
  check(
    'week across the new year runs Mon 2025-12-29 to Sun 2026-01-04',
    crossWeek.start === '2025-12-29' && crossWeek.end === '2026-01-04',
  );
  check(
    'its push-ups come from both years',
    crossWeek.training.pushups === 18 + 10 + 22,
    `${crossWeek.training.pushups}`,
  );
  check(
    'its previous week is 2025-12-22 to 2025-12-28',
    crossWeek.previous.start === '2025-12-22' && crossWeek.previous.end === '2025-12-28',
  );
  check(
    'previous week push-ups',
    crossWeek.compare.pushups.previous === 20 + 15,
    `${crossWeek.compare.pushups.previous}`,
  );
  check(
    'delta and percent across the boundary',
    crossWeek.compare.pushups.delta === 50 - 35 && near(crossWeek.compare.pushups.pct!, (15 / 35) * 100),
  );

  const jan = buildReport(data, { kind: 'month', start: '2026-01-15' }, t, ctx);
  check(
    'January compares with December of the year before',
    jan.previous.start === '2025-12-01' && jan.previous.end === '2025-12-31' && !jan.previous.partial,
  );
  const decReps = sum(rowsIn(data.sets, '2025-12-01', '2025-12-31').map((s) => s.reps ?? 0));
  check(
    'December push-ups are the previous value',
    jan.compare.pushups.previous === decReps,
    `${jan.compare.pushups.previous} vs ${decReps}`,
  );
  const janReps = sum(rowsIn(data.sets, '2026-01-01', '2026-01-31').map((s) => s.reps ?? 0));
  check('January total', jan.training.pushups === janReps && jan.compare.pushups.value === janReps);
  check('percent of the month comparison', near(jan.compare.pushups.pct!, ((janReps - decReps) / decReps) * 100));

  const year = buildReport(data, { kind: 'year', start: '2026-03-03' }, t, ctx);
  check(
    'year 2026 so far compares with 2025 up to the same day (2025-02-10)',
    year.previous.partial && year.previous.compareEnd === '2025-02-10' && year.previous.start === '2025-01-01',
  );
  check(
    '2025 has no training up to 10 Feb: nothing to compare, so null and no NaN',
    year.compare.pushups.previous === null && year.compare.pushups.delta === null && year.compare.pushups.pct === null,
  );
  const y25 = buildReport(data, { kind: 'year', start: '2025-06-01' }, t, ctx);
  check(
    'year 2025 holds December 2025',
    y25.training.pushups === sum(rowsIn(data.sets, '2025-01-01', '2025-12-31').map((s) => s.reps ?? 0)),
  );
  check(
    '2025 has no earlier year with data: no deltas, no NaN',
    y25.compare.pushups.delta === null && y25.compare.pushups.pct === null && scanNumbers(y25).length === 0,
  );
}

{
  // Exact numbers: 100 vs 80 push-ups, then 60 vs 80, then a previous week with only a run.
  const data = emptyData('2026-11-01');
  const week = (monday: DayKey, reps: number) => {
    for (let i = 0; i < 5; i++) data.sets.push(pushSet(addDays(monday, i), reps / 5));
    data.sessions.push(session(addDays(monday, 0), 1800));
  };
  week('2026-11-09', 80);
  week('2026-11-16', 100);
  week('2026-11-23', 60);
  data.cardio.push(cardio('2026-11-30', 4000, 1500));
  const t = '2026-12-20';
  const ctx = prepareReport(data, t);
  const up = buildReport(data, { kind: 'week', start: '2026-11-16' }, t, ctx);
  check('100 vs 80: delta +20, +25 percent', up.compare.pushups.delta === 20 && up.compare.pushups.pct === 25);
  const down = buildReport(data, { kind: 'week', start: '2026-11-23' }, t, ctx);
  check('60 vs 100: delta -40, -40 percent', down.compare.pushups.delta === -40 && down.compare.pushups.pct === -40);
  const cardioOnly = buildReport(data, { kind: 'week', start: '2026-11-30' }, t, ctx);
  check(
    'cardio only after a push-up week: push-ups 0 vs 60 gives -100 percent',
    cardioOnly.compare.pushups.pct === -100 && cardioOnly.compare.pushups.delta === -60,
  );
  const afterCardio = buildReport(data, { kind: 'week', start: '2026-12-07' }, t, ctx);
  check(
    'empty week after a cardio week: no data, deltas stay finite',
    afterCardio.status === 'empty' &&
      afterCardio.compare.pushups.delta === 0 &&
      afterCardio.compare.pushups.pct === null,
  );
  // Previous week had data but zero push-ups: percent must be null, never Infinity or NaN.
  data.sets.push(pushSet('2026-12-08', 20));
  const ctx2 = prepareReport(data, t);
  const fromZero = buildReport(data, { kind: 'week', start: '2026-12-07' }, t, ctx2);
  check(
    'previous value 0: delta is the value, percent is null',
    fromZero.compare.pushups.previous === 0 &&
      fromZero.compare.pushups.delta === 20 &&
      fromZero.compare.pushups.pct === null,
  );
  const first = buildReport(data, { kind: 'week', start: '2026-11-09' }, t, ctx2);
  check(
    'first week with data: previous period is empty, so delta and percent are null',
    first.compare.pushups.delta === null && first.compare.pushups.pct === null && first.compare.pushups.value === 80,
  );
  check('previous period reports that it has no data', first.previous.hasData === false);
  for (const key of Object.keys(first.compare) as CompareKey[]) {
    const c = first.compare[key];
    if (c.delta !== null || c.pct !== null) check(`first week: compare.${key} stays empty`, false);
  }
}

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Empty periods');

{
  const early = buildReport(main, { kind: 'week', start: '2026-08-31' }, TODAY, mainCtx);
  check(
    'week before the first entry says "noch keine Daten"',
    early.status === 'beforeData' && early.highlights.length === 0,
  );
  const y25 = buildReport(main, { kind: 'year', start: '2025-01-01' }, TODAY, mainCtx);
  check('year before the first entry', y25.status === 'beforeData');
  check(
    'all numbers of an empty period are zero or null, never NaN',
    scanNumbers(y25).length === 0 && y25.training.pushups === 0 && y25.compare.pushups.delta === null,
  );
  check('empty period has no hero number but a defined hero', y25.hero.value === 0);
  check(
    'empty period still has the right series length',
    y25.series.length === 12 && y25.series.every((p) => p.pushups === 0),
  );
  check('empty period without food rows has null averages', y25.food?.avgKcal === null && y25.water.avgMl === null);
  const future = buildReport(main, { kind: 'week', start: '2026-12-14' }, TODAY, mainCtx);
  check('future week', future.status === 'future' && future.elapsed === 0 && scanNumbers(future).length === 0);
  check(
    'future week series are all marked future',
    future.series.every((p) => p.future),
  );

  const gap = baseScenario('2026-09-07', TODAY, (day) => !inRange(day, '2026-10-12', '2026-10-18'));
  const gapWeek = buildReport(gap, { kind: 'week', start: '2026-10-12' }, TODAY);
  check(
    'a week without entries between two data weeks is "empty"',
    gapWeek.status === 'empty' && gapWeek.training.pushups === 0 && gapWeek.highlights.length === 0,
  );
  check('its comparison to the week before is a real drop to zero', gapWeek.compare.pushups.pct === -100);
  const afterGap = buildReport(gap, { kind: 'week', start: '2026-10-19' }, TODAY);
  check(
    'the week after the gap has an empty week before it: nothing to compare, so null',
    afterGap.compare.pushups.pct === null &&
      afterGap.compare.pushups.delta === null &&
      afterGap.previous.hasData === false,
  );

  const noData = emptyData('2026-12-01');
  const nothing = buildReport(noData, { kind: 'month', start: TODAY }, TODAY);
  check(
    'a user without any entry gets "noch keine Daten" for the current month',
    nothing.status === 'beforeData' && scanNumbers(nothing).length === 0 && nothing.firstDay === undefined,
  );
}

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Leap year');

{
  const data = emptyData('2024-01-01');
  for (const day of ['2024-02-28', '2024-02-29', '2024-03-01']) data.sets.push(pushSet(day, 12));
  const t = '2024-03-05';
  const feb = buildReport(data, { kind: 'month', start: '2024-02-10' }, t);
  check(
    'February 2024 report has 29 days and 29 series points',
    feb.days === 29 && feb.series.length === 29 && feb.end === '2024-02-29',
  );
  check('February 29th is counted', feb.training.pushups === 24 && feb.series[28]!.pushups === 12);
  const mar = buildReport(data, { kind: 'month', start: t }, t);
  check(
    'March compares with February 1st to 5th (5 days elapsed)',
    mar.elapsed === 5 && mar.previous.start === '2024-02-01' && mar.previous.compareEnd === '2024-02-05',
  );
  check(
    'no training in those February days: nothing to compare',
    mar.compare.pushups.delta === null && mar.compare.pushups.pct === null,
  );
  const apr = buildReport(data, { kind: 'month', start: '2024-04-15' }, '2024-04-20');
  check(
    'a 30 day month looks back at a 31 day month with the same elapsed days',
    apr.previous.compareEnd === '2024-03-20',
  );
  const y = buildReport(data, { kind: 'year', start: t }, t);
  check('leap year has 366 days and 12 series months', y.days === 366 && y.series.length === 12);
  check('February in the year series holds the 29th', y.series[1]!.pushups === 24 && y.series[1]!.end === '2024-02-29');
  const marEnd = buildReport(data, { kind: 'month', start: '2024-03-31' }, '2024-03-31');
  check('March 31st compares with all 29 days of February (clamped)', marEnd.previous.compareEnd === '2024-02-29');
  const y25 = buildReport(data, { kind: 'year', start: '2025-01-01' }, '2025-03-01');
  check(
    'year after a leap year: 60 days so far are compared with the first 60 days of 2024',
    y25.elapsed === 60 && y25.previous.compareEnd === '2024-02-29',
    y25.previous.compareEnd,
  );
}

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Details: records, camera, pace, weight, minors, food switch');

{
  const data = emptyData('2026-11-01');
  data.sets.push(pushSet('2026-11-09', 20), pushSet('2026-11-12', 25), pushSet('2026-11-13', 30));
  data.sets.push(pushSet('2026-11-16', 25, { source: 'camera', validReps: 8, invalidReps: 2, reps: 10, quality: 80 }));
  data.sets.push(pushSet('2026-11-17', 12, { source: 'camera', validReps: 12, invalidReps: 0 }));
  data.sets.push(pushSet('2026-11-18', 500, { source: 'manual' })); // typo, must not count
  data.sets.push(pushSet('2026-11-18', 9, { exerciseId: 'pushup_knee' }));
  const t = '2026-12-20';
  const w1 = buildReport(data, { kind: 'week', start: '2026-11-09' }, t);
  check(
    'records inside the week, only real earlier values count as "beaten"',
    w1.training.records.length === 3 && w1.training.newRecord?.reps === 30 && w1.training.newRecord.previous === 25,
  );
  const w2 = buildReport(data, { kind: 'week', start: '2026-11-16' }, t);
  check(
    'camera share counts valid reps',
    near(w2.training.camera.share!, 20 / 22) && w2.training.camera.valid === 20 && w2.training.camera.invalid === 2,
    `${w2.training.camera.share}`,
  );
  check(
    'a typo is neither counted nor the best set',
    w2.training.bestSet === 12 && w2.training.pushups === 8 + 12 + 9,
    `${w2.training.pushups} best ${w2.training.bestSet}`,
  );
  check('no camera data gives null share', w1.training.camera.share === null);
  check('no RPE gives null, never NaN', w1.training.rpeAvg === null);
  const data2 = emptyData('2026-11-01');
  data2.sessions.push(session('2026-11-09', 1200, { rpe: 6 }), session('2026-11-11', 1200, { rpe: 8 }));
  data2.sets.push(pushSet('2026-11-09', 10, { rpe: 9 }));
  check(
    'RPE average uses the workout ratings',
    buildReport(data2, { kind: 'week', start: '2026-11-09' }, t).training.rpeAvg === 7,
  );

  const pace = emptyData('2026-11-01');
  pace.cardio.push(
    cardio('2026-11-09', 5000, 1800, { bestKmSec: 310 }),
    cardio('2026-11-10', 3000, 1000, { bestKmSec: 12 }),
    cardio('2026-11-11', 8000, 3000, { kind: 'bike' }),
    cardio('2026-11-12', 1000, 900, { kind: 'walk' }),
  );
  const pr = buildReport(pace, { kind: 'week', start: '2026-11-09' }, t);
  check(
    'best pace is the fastest sensible kilometre',
    pr.endurance.bestPace?.secPerKm === 310 && pr.endurance.bestPace.basis === 'km',
  );
  check(
    'runs, rides and walks are separated',
    pr.endurance.runs === 2 && pr.endurance.rides === 1 && pr.endurance.walks === 1 && pr.endurance.other === 0,
  );
  check(
    'endurance km and minutes',
    near(pr.endurance.km, 17) && pr.endurance.minutes === Math.round((1800 + 1000 + 3000 + 900) / 60),
  );
  const silly = emptyData('2026-11-01');
  silly.cardio.push(cardio('2026-11-09', 5000, 1800, { bestKmSec: 12 }));
  const sr = buildReport(silly, { kind: 'week', start: '2026-11-09' }, t);
  check(
    'an impossible kilometre time falls back to the average pace of the run',
    sr.endurance.bestPace?.basis === 'run' && near(sr.endurance.bestPace.secPerKm, 360),
  );
  const none = buildReport(data2, { kind: 'week', start: '2026-11-09' }, t);
  check('no run, no pace', none.endurance.bestPace === undefined && none.endurance.sessions === 0);

  const body = emptyData('2026-11-01');
  body.body.push(
    weigh('2026-11-09', 82.4, 7),
    weigh('2026-11-09', 82.0, 9),
    weigh('2026-11-12', 81.6),
    weigh('2026-11-15', 81.2),
  );
  const br = buildReport(body, { kind: 'week', start: '2026-11-09' }, t);
  check(
    'weight: first and last day, the latest entry of a day wins',
    br.body.first?.kg === 82 && br.body.last?.kg === 81.2 && near(br.body.delta!, -0.8) && br.body.weighIns === 3,
  );
  const one = emptyData('2026-11-01');
  one.body.push(weigh('2026-11-09', 82));
  const orr = buildReport(one, { kind: 'week', start: '2026-11-09' }, t);
  check('a single weigh-in has no delta', orr.body.delta === null && orr.body.first?.kg === 82);

  const minor = emptyData('2026-11-01', { birthYear: 2012 });
  minor.food.push(food('2026-11-09', 500, 20));
  const mr = buildReport(minor, { kind: 'week', start: '2026-11-09' }, t);
  check('minors get no calorie target', mr.food?.kcalTarget === null && mr.food.avgKcal === 500);
  const off = emptyData('2026-11-01', { foodEnabled: false });
  off.food.push(food('2026-11-09', 500, 20));
  off.sets.push(pushSet('2026-11-09', 10));
  check(
    'food tracking off: no food block',
    buildReport(off, { kind: 'week', start: '2026-11-09' }, t).food === undefined,
  );
}

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Highlights are only written when they are true');

const IMPROVE: CompareKey[] = ['pushups', 'minutes', 'km', 'sessions', 'activeDays', 'xp'];
const R = REPORT_RULES;

/** The condition behind every sentence, written down again from the numbers of the report. */
function conditions(r: Report): Record<string, boolean> {
  const bestPct = Math.max(
    -1,
    ...IMPROVE.map((k) => (r.compare[k].pct !== null && (r.compare[k].previous ?? 0) > 0 ? r.compare[k].pct! : -1)),
  );
  const food = r.food;
  const planned = r.training.plannedDays;
  const done = r.training.plannedDone;
  return {
    record:
      !!r.training.newRecord &&
      r.training.newRecord.previous > 0 &&
      r.training.newRecord.reps > r.training.newRecord.previous,
    improve: bestPct >= R.improvePct,
    consistency:
      (planned >= R.consistencyMinPlanned && done === planned) ||
      (planned >= R.consistencyMostMinPlanned && done / planned >= R.consistencyMostShare),
    streak: r.progress.longestStreak >= R.streakMin,
    level: r.progress.levelsGained >= 1,
    badges: r.progress.badges.length >= 1,
    quests: r.progress.quests >= R.questsMin,
    weight: r.body.delta !== null && Math.abs(r.body.delta) >= R.weightMinKg,
    logging: !!food && food.days >= R.loggingMinDays && food.days / Math.max(1, r.elapsed) >= R.loggingMinShare,
    bestDay: !!r.bestDay && r.training.activeDays >= 2,
    summary: r.training.activeDays >= 1,
    hintProtein:
      !!food &&
      food.days >= R.hintMinDays &&
      food.avgProtein !== null &&
      food.avgProtein < food.proteinTarget * R.proteinGap,
    hintWater: r.water.days >= R.hintMinDays && r.water.avgMl !== null && r.water.avgMl < r.water.goalMl * R.waterGap,
    hintRest: r.kind === 'week' && r.training.activeDays >= R.restDaysInWeek,
    hintEndurance:
      r.kind !== 'year' && r.training.activeDays >= R.enduranceMinTrainingDays && r.endurance.sessions === 0,
  };
}

function soundness(name: string, r: Report) {
  const cond = conditions(r);
  const wrong = r.highlights.filter((h) => !cond[h.id]).map((h) => h.id);
  check(`${name}: every sentence has a true condition`, wrong.length === 0, wrong.join(','));
  const hints = r.highlights.filter((h) => h.tone === 'hint');
  check(
    `${name}: at most one hint, at most ${R.maxHighlights} sentences, hint last`,
    hints.length <= 1 &&
      r.highlights.length <= R.maxHighlights &&
      (!hints.length || r.highlights[r.highlights.length - 1]!.tone === 'hint'),
  );
  check(
    `${name}: sentences are real text`,
    r.highlights.every((h) => h.text.length > 10 && scanNumbers(h.text).length === 0),
  );
  const order = [
    'record',
    'improve',
    'level',
    'badges',
    'consistency',
    'streak',
    'logging',
    'quests',
    'weight',
    'bestDay',
    'summary',
  ];
  const goods = order.filter((id) => cond[id]);
  const hintIds = ['hintProtein', 'hintWater', 'hintRest', 'hintEndurance'].filter((id) => cond[id]);
  const expected = [
    ...goods.slice(0, hintIds.length ? R.maxHighlights - 1 : R.maxHighlights),
    ...(hintIds[0] ? [hintIds[0]] : []),
  ];
  check(
    `${name}: nothing true is left out`,
    same(
      r.highlights.map((h) => h.id),
      expected,
    ),
    `${r.highlights.map((h) => h.id).join(',')} vs ${expected.join(',')}`,
  );
}

// Property check over every week, month and year of the main scenario.
{
  let periods = 0;
  let broken = 0;
  let missing = 0;
  for (const kind of ['week', 'month', 'year'] as PeriodKind[]) {
    for (let p = periodOf(kind, '2026-08-01'); p.start <= TODAY; p = shiftPeriod(p, 1)) {
      const r = buildReport(main, p, TODAY, mainCtx);
      periods++;
      const cond = conditions(r);
      if (r.highlights.some((h) => !cond[h.id])) broken++;
      if (r.status === 'ok' && r.highlights.length < 1) missing++;
      if (r.status !== 'ok' && r.highlights.length) broken++;
      if (scanNumbers(r).length) broken++;
    }
  }
  check(
    `property check over ${periods} periods: sentences always true, text without NaN`,
    broken === 0,
    `${broken} broken`,
  );
  check('every period with data has at least one sentence', missing === 0, `${missing} without`);
}

{
  const wk = buildReport(main, { kind: 'week', start: '2026-11-23' }, TODAY, mainCtx);
  soundness('main scenario week', wk);
  check(
    'record sentence appears when a record was broken',
    wk.highlights.some((h) => h.id === 'record'),
  );
  check(
    'protein hint appears: eating about 100 g of 144 g',
    wk.highlights.some((h) => h.id === 'hintProtein') &&
      /100 g/.test(wk.highlights.find((h) => h.id === 'hintProtein')!.text),
  );
  const text = wk.highlights.map((h) => h.text).join(' | ');
  console.log(`     ${text}`);
}

{
  // Protein: gap, no gap, too few days, food switched off
  const make = (protein: number, days: number, foodEnabled = true) => {
    const d = emptyData('2026-11-01', { foodEnabled, proteinTargetOverride: 120 });
    for (let i = 0; i < days; i++) d.food.push(food(addDays('2026-11-09', i), 2000, protein));
    for (let i = 0; i < 3; i++) d.sets.push(pushSet(addDays('2026-11-09', i * 2), 12));
    return buildReport(d, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  };
  const has = (r: Report, id: string) => r.highlights.some((h) => h.id === id);
  check('protein hint with a clear gap (90 of 120 g)', has(make(90, 5), 'hintProtein'));
  check('no protein hint just above the 85 percent line (103 of 120 g)', !has(make(103, 5), 'hintProtein'));
  check('protein hint at 101 g (below 85 percent of 120 g = 102)', has(make(101, 5), 'hintProtein'));
  check('no protein hint when the target is met', !has(make(130, 5), 'hintProtein'));
  check('no protein hint with fewer than three food days', !has(make(40, 2), 'hintProtein'));
  check('no protein hint with food tracking off', !has(make(40, 5, false), 'hintProtein'));
  soundness('protein gap', make(90, 5));
}

{
  const has = (r: Report, id: string) => r.highlights.some((h) => h.id === id);
  // Water
  const make = (ml: number, days: number) => {
    const d = emptyData('2026-11-01');
    for (let i = 0; i < days; i++) d.water.push(water(addDays('2026-11-09', i), ml));
    d.sets.push(pushSet('2026-11-09', 12));
    return buildReport(d, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  };
  check('water hint when well below the goal (1000 of 2500 ml)', has(make(1000, 4), 'hintWater'));
  check('no water hint at 75 percent of the goal', !has(make(1900, 4), 'hintWater'));
  check('no water hint with only two days', !has(make(500, 2), 'hintWater'));

  // Rest and endurance hints
  const six = emptyData('2026-11-01');
  for (let i = 0; i < 6; i++) six.sets.push(pushSet(addDays('2026-11-09', i), 12));
  const sr = buildReport(six, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check('rest hint after six training days in a week', has(sr, 'hintRest'));
  check('only one hint is shown even if two apply', sr.highlights.filter((h) => h.tone === 'hint').length === 1);
  soundness('six training days', sr);
  const five = emptyData('2026-11-01');
  for (let i = 0; i < 5; i++) five.sets.push(pushSet(addDays('2026-11-09', i), 12));
  const fr = buildReport(five, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check('no rest hint after five days', !has(fr, 'hintRest') && has(fr, 'hintEndurance'));
  five.cardio.push(cardio('2026-11-14', 3000, 900));
  check(
    'no endurance hint when there was a run',
    !has(buildReport(five, { kind: 'week', start: '2026-11-09' }, '2026-12-20'), 'hintEndurance'),
  );
}

{
  const has = (r: Report, id: string) => r.highlights.some((h) => h.id === id);
  // Improvement needs a real earlier value and at least 10 percent
  const make = (prev: number, now: number) => {
    const d = emptyData('2026-11-01');
    d.sets.push(pushSet('2026-11-10', prev), pushSet('2026-11-17', now));
    d.sessions.push(session('2026-11-10', 600), session('2026-11-17', 600));
    return buildReport(d, { kind: 'week', start: '2026-11-16' }, '2026-12-20');
  };
  check(
    'improvement of 25 percent is written',
    has(make(20, 25), 'improve') && /25 %/.test(make(20, 25).highlights.find((h) => h.id === 'improve')!.text),
  );
  check('improvement of 5 percent is not', !has(make(20, 21), 'improve'));
  check('a drop is not an improvement', !has(make(20, 15), 'improve'));
  const noPrev = emptyData('2026-11-01');
  noPrev.sets.push(pushSet('2026-11-17', 20));
  check(
    'no improvement sentence without an earlier week',
    !has(buildReport(noPrev, { kind: 'week', start: '2026-11-16' }, '2026-12-20'), 'improve'),
  );
  const improveText = make(20, 25).highlights.find((h) => h.id === 'improve')!.text;
  check(
    'improvement names the quantity and both values',
    /Liegestütze/.test(improveText) && /25 statt 20/.test(improveText),
    improveText,
  );

  // Records: no record in the first week ever, and none when the best did not change
  const first = emptyData('2026-11-01');
  first.sets.push(pushSet('2026-11-17', 20));
  check(
    'the very first set is not announced as a broken record',
    !has(buildReport(first, { kind: 'week', start: '2026-11-16' }, '2026-12-20'), 'record'),
  );
  const same2 = emptyData('2026-11-01');
  same2.sets.push(pushSet('2026-11-10', 20), pushSet('2026-11-17', 20));
  check(
    'equal best set is no record',
    !has(buildReport(same2, { kind: 'week', start: '2026-11-16' }, '2026-12-20'), 'record'),
  );
  const better = emptyData('2026-11-01');
  better.sets.push(pushSet('2026-11-10', 20), pushSet('2026-11-17', 24));
  const bt = buildReport(better, { kind: 'week', start: '2026-11-16' }, '2026-12-20').highlights.find(
    (h) => h.id === 'record',
  );
  check(
    'a higher best set is a record with the right numbers',
    !!bt && /24/.test(bt.text) && /4 mehr/.test(bt.text),
    bt?.text,
  );

  // Streak and consistency
  const run = emptyData('2026-11-01');
  for (let i = 0; i < 6; i++) run.sets.push(pushSet(addDays('2026-11-09', i), 12));
  const rr = buildReport(run, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check('six days in a row give a streak of six', rr.progress.longestStreak === 6 && rr.progress.currentStreak === 6);
  soundness('six days in a row', rr);
  // The streak sentence names the real number wherever it is written.
  let streakSentences = 0;
  let streakWrong = 0;
  const lean = baseScenario('2026-09-07', TODAY);
  lean.food = [];
  lean.water = [];
  lean.body = [];
  const leanCtx = prepareReport(lean, TODAY);
  for (let p = periodOf('week', '2026-09-07'); p.start <= TODAY; p = shiftPeriod(p, 1)) {
    const wr = buildReport(lean, p, TODAY, leanCtx);
    const s = wr.highlights.find((h) => h.id === 'streak');
    if (!s) continue;
    streakSentences++;
    if (!s.text.includes(`${wr.progress.longestStreak} Tage`)) streakWrong++;
  }
  check(
    'the streak sentence appears in some weeks and always names the real number',
    streakSentences > 0 && streakWrong === 0,
    `${streakSentences} sentences, ${streakWrong} wrong`,
  );
  const gapRun = emptyData('2026-11-01');
  for (const i of [0, 1, 3, 4]) gapRun.sets.push(pushSet(addDays('2026-11-09', i), 12));
  const gr = buildReport(gapRun, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check(
    'a gap on a planned day breaks the streak: no streak sentence below five',
    gr.progress.longestStreak < R.streakMin && !has(gr, 'streak'),
    `${gr.progress.longestStreak}`,
  );

  const plan = emptyData('2026-11-01'); // trains Mon, Wed, Fri
  for (const d of ['2026-11-09', '2026-11-11', '2026-11-13']) plan.sets.push(pushSet(d, 12));
  const all = buildReport(plan, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check(
    'all three planned days done',
    all.training.plannedDays === 3 &&
      all.training.plannedDone === 3 &&
      has(all, 'consistency') &&
      /Alle 3/.test(all.highlights.find((h) => h.id === 'consistency')!.text),
  );
  const missed = emptyData('2026-11-01');
  for (const d of ['2026-11-09']) missed.sets.push(pushSet(d, 12));
  const mr = buildReport(missed, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check(
    'one of three planned days done: no consistency sentence',
    mr.training.plannedDone === 1 && !has(mr, 'consistency'),
  );
  const vac = emptyData('2026-11-01');
  vac.plan.vacations = [{ from: '2026-11-10', to: '2026-11-15' }];
  vac.sets.push(pushSet('2026-11-09', 12));
  const vr = buildReport(vac, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check('vacation days are not planned', vr.training.plannedDays === 1 && vr.training.plannedDone === 1);
  const beforeStart = emptyData('2026-11-11');
  beforeStart.sets.push(pushSet('2026-11-09', 12));
  check(
    'planned days start with the programme',
    buildReport(beforeStart, { kind: 'week', start: '2026-11-09' }, '2026-12-20').training.plannedDays === 2,
  );

  // Weight sentence
  const wt = emptyData('2026-11-01');
  wt.body.push(weigh('2026-11-09', 82), weigh('2026-11-15', 81.2));
  wt.sets.push(pushSet('2026-11-09', 12));
  const wr = buildReport(wt, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check(
    'weight change of 0.8 kg is written with both values',
    has(wr, 'weight') &&
      /82/.test(wr.highlights.find((h) => h.id === 'weight')!.text) &&
      /0,8 kg/.test(wr.highlights.find((h) => h.id === 'weight')!.text),
  );
  const small = emptyData('2026-11-01');
  small.body.push(weigh('2026-11-09', 82), weigh('2026-11-15', 81.8));
  small.sets.push(pushSet('2026-11-09', 12));
  check(
    'a change under half a kilo is not mentioned',
    !has(buildReport(small, { kind: 'week', start: '2026-11-09' }, '2026-12-20'), 'weight'),
  );

  // Logging
  const log = emptyData('2026-11-01');
  for (let i = 0; i < 6; i++) log.food.push(food(addDays('2026-11-09', i), 2000, 130));
  log.sets.push(pushSet('2026-11-09', 12));
  const lr = buildReport(log, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check(
    'food logged on six of seven days',
    has(lr, 'logging') && /6 von 7/.test(lr.highlights.find((h) => h.id === 'logging')!.text),
  );
  const logOff = emptyData('2026-11-01', { foodEnabled: false });
  for (let i = 0; i < 6; i++) logOff.food.push(food(addDays('2026-11-09', i), 2000, 130));
  logOff.sets.push(pushSet('2026-11-09', 12));
  check(
    'no logging sentence with food switched off',
    !has(buildReport(logOff, { kind: 'week', start: '2026-11-09' }, '2026-12-20'), 'logging'),
  );

  // Level and badges
  const big = emptyData('2026-11-01');
  for (let i = 0; i < 5; i++)
    big.sets.push(pushSet(addDays('2026-11-09', i), 30 + i, { source: 'camera', validReps: 30 + i }));
  const bgr = buildReport(big, { kind: 'week', start: '2026-11-09' }, '2026-12-20');
  check(
    'a strong first week unlocks badges and levels',
    bgr.progress.badges.length > 0 && bgr.progress.levelsGained >= 1 && has(bgr, 'badges') && has(bgr, 'level'),
  );
  check(
    'level numbers are consistent',
    bgr.progress.levelEnd === bgr.progress.levelStart + bgr.progress.levelsGained && bgr.progress.levelStart === 1,
  );
  const after = buildReport(big, { kind: 'week', start: '2026-11-16' }, '2026-12-20');
  check(
    'the week after has no badges that were already unlocked',
    after.progress.badges.every((id) => !bgr.progress.badges.includes(id)),
  );
}

// ---------------------------------------------------------------------------------------------------------------
console.log('-- Cost');

{
  // The app passes its own derived values in, so only the report part counts.
  const big = baseScenario('2024-01-01', TODAY);
  const derived = computeDerived(big, [], TODAY);
  const t0 = performance.now();
  const ctx = prepareReport(big, TODAY, derived);
  const t1 = performance.now();
  let count = 0;
  for (const kind of ['week', 'month', 'year'] as PeriodKind[]) {
    for (let p = periodOf(kind, TODAY), i = 0; i < 6; i++, p = shiftPeriod(p, -1)) {
      buildReport(big, p, TODAY, ctx);
      count++;
    }
  }
  const t2 = performance.now();
  console.log(
    `     ${big.sets.length} sets: context ${Math.round(t1 - t0)} ms, ${count} reports ${Math.round(t2 - t1)} ms`,
  );
  check(
    'three years of data: the context and 18 reports build in a few seconds at most',
    t2 - t1 < 4000 && t1 - t0 < 1000,
  );
  check('toDayKey of today is a real day key (sanity)', /^\d{4}-\d{2}-\d{2}$/.test(toDayKey(Date.now())));
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed');
if (failed) process.exit(1);
