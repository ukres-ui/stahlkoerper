/** Checks the dynamic daily goals: different people, missing data, safety for minors, progression up and down, limits. Run: npm run simulate:goals */
import { defaultPlan, defaultProfile } from '../src/data/defaults';
import { addDays, weekStart } from '../src/domain/dates';
import { computeDerived } from '../src/domain/derived';
import { GOALS, activityFor, bestBefore, goalTimeline, proteinBase, waterBase, type GoalTimeline } from '../src/domain/goals';
import { bmr, energyTargets, minorFloorKcal } from '../src/domain/nutrition';
import { indexByDay } from '../src/domain/quests';
import { computeStats } from '../src/domain/stats';
import type { AppData, DayKey, Profile } from '../src/domain/types';

let failed = 0;
const check = (name: string, ok: boolean, detail: string | number = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== '' ? `  (${detail})` : ''}`);
};

const START = '2026-03-02' as DayKey; // a Monday
const day = (n: number) => addDays(START, n);
let seq = 0;
const row = () => ({ id: `r${++seq}`, createdAt: seq, updatedAt: seq });

function person(patch: Partial<Profile>): AppData {
  return {
    profile: { ...defaultProfile(0), name: 'Test', startMaxPushups: 12, ...patch },
    plan: { ...defaultPlan([0, 2, 4], 0), programStart: START, trainingDaysHistory: [{ from: addDays(START, -60), days: [0, 2, 4] }] },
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

const timeline = (data: AppData, today: DayKey, since: DayKey = addDays(START, -70)): GoalTimeline => {
  const stats = computeStats(data);
  return goalTimeline({ data, index: indexByDay(data), today, implausible: stats.implausibleSets, trainingDays: stats.trainingDays, maxOn: bestBefore(data, stats.implausibleSets), since });
};

const train = (data: AppData, d: DayKey, reps = 20) => {
  data.sets.push({ ...row(), day: d, at: 0, exerciseId: 'pushup_std', reps, source: 'camera', validReps: reps, quality: 90 });
  data.sessions.push({ ...row(), day: d, startedAt: 0, endedAt: 1, templateId: 'push', title: 'x', activeSeconds: 1500, kcal: 100, completed: true });
};
const drink = (data: AppData, d: DayKey, ml: number) => data.water.push({ ...row(), day: d, ml });
const eat = (data: AppData, d: DayKey, proteinG: number) =>
  data.food.push({ ...row(), day: d, at: 0, foodId: 'x', grams: 100, meal: 'lunch', name: 'x', snapshot: { kcal: 400, protein: proteinG, carbs: 10, fat: 5 } });

// ---- Base formulas ----
check('Mifflin-St Jeor: man 80 kg, 180 cm, 30 years = 1780 kcal', Math.round(bmr(80, 180, 30, 'm')) === 1780);
check('water is about 35 ml per kg, rounded to 100 ml', waterBase(60, false) === 2100 && waterBase(80, false) === 2800);
check('water has a floor and a ceiling', waterBase(30, false) === GOALS.water.minMl && waterBase(140, false) === GOALS.water.maxMl && waterBase(120, true) === GOALS.water.minorMaxMl);
check('water without weight is a careful default', waterBase(undefined, true) === GOALS.water.fallbackMl);
check('protein grows with training from 1.2 to 1.6 g/kg', proteinBase(70, 0, false) === 85 && proteinBase(70, 3, false) === 100 && proteinBase(70, 6, false) === 110, `${proteinBase(70, 0, false)}/${proteinBase(70, 3, false)}/${proteinBase(70, 6, false)}`);
check('activity factor rises smoothly and is capped', activityFor(0, false) === 1.25 && activityFor(3, false) > activityFor(2, false) && activityFor(9, false) === GOALS.activity.max && activityFor(0, true) === GOALS.activity.minorMin);

// ---- A light 13 year old ----
const kid = person({ birthYear: 2013, heightCm: 158, weightKg: 45, sex: 'm', calorieMode: 'cut', kcalTargetOverride: 1200 });
const kidGoals = timeline(kid, day(2)).today;
check('13 years, 45 kg: water 1600 ml base, plus bonus on a training day', kidGoals.waterMl === 1600 + GOALS.water.trainingBonusMl && kidGoals.trainingDay, kidGoals.waterMl);
check('13 years: rest day has no bonus', timeline(kid, day(1)).today.waterMl === 1600);
check('13 years: protein 1.2 to 1.6 g/kg', kidGoals.proteinG >= 45 * 1.2 - 3 && kidGoals.proteinG <= 45 * 1.6 + 3, kidGoals.proteinG);
check('13 years: energy is never below the reference for the age', (kidGoals.energy.kcal ?? 0) >= minorFloorKcal(13, 'm'), kidGoals.energy.kcal);
check('13 years: no deficit, no manual calorie override, no warnings', kidGoals.energy.mode === 'maintain' && kidGoals.energy.kcal !== 1200 && !kidGoals.energy.belowBmr && !kidGoals.energy.floored);
check('13 years: energy is at least the calculated need', (kidGoals.energy.kcal ?? 0) >= (kidGoals.energy.tdee ?? 0) - 25, `${kidGoals.energy.kcal} vs ${kidGoals.energy.tdee}`);
const tinyKid = timeline(person({ birthYear: 2014, heightCm: 140, weightKg: 32, sex: 'w' }), day(2)).today;
check('very light child: floors hold (water, protein, energy)', tinyKid.waterMl >= GOALS.water.minMl && tinyKid.proteinG >= GOALS.protein.minG && (tinyKid.energy.kcal ?? 0) >= 1900, `${tinyKid.waterMl} ml, ${tinyKid.proteinG} g, ${tinyKid.energy.kcal} kcal`);

// ---- A heavy adult ----
const heavy = person({ birthYear: 1986, heightCm: 185, weightKg: 125, sex: 'm', calorieMode: 'cut' });
const heavyGoals = timeline(heavy, day(1)).today;
check('adult 125 kg: water capped at 3500 ml', heavyGoals.waterMl === GOALS.water.maxMl, heavyGoals.waterMl);
check('adult 125 kg: protein within 1.0 to 2.0 g/kg', heavyGoals.proteinG >= 125 && heavyGoals.proteinG <= 250, heavyGoals.proteinG);
check('adult cutting: deficit at most 500 kcal and not below 1500', heavyGoals.energy.tdee! - heavyGoals.energy.kcal! <= 500 && heavyGoals.energy.kcal! >= 1500, `${heavyGoals.energy.tdee} -> ${heavyGoals.energy.kcal}`);
check('adult: manual calorie and protein targets win', (() => {
  const g = timeline(person({ birthYear: 1986, heightCm: 185, weightKg: 125, sex: 'm', kcalTargetOverride: 2400, proteinTargetOverride: 150 }), day(1)).today;
  return g.energy.kcal === 2400 && g.proteinG === 150 && g.energy.protein === 150 && g.why.protein === 'manual' && g.why.kcal === 'manual';
})());
check('manual water goal wins and gets no bonus', (() => {
  const g = timeline(person({ weightKg: 70, waterManual: true, waterGoalMl: 3250 }), day(2)).today;
  return g.waterMl === 3250 && g.why.water === 'manual' && !g.trainingDay;
})());

// ---- Missing data ----
const blank = timeline(person({}), day(1)).today;
check('no body data: defaults and a list of what is missing', blank.waterMl === GOALS.water.fallbackMl && blank.proteinG === GOALS.protein.fallbackG && blank.missing.join() === 'weightKg,heightCm,birthYear' && blank.why.water === 'fallback', `${blank.waterMl} ml, ${blank.proteinG} g`);
check('no body data: energy is the generic default, marked as not personal', blank.energy.kcal === 2200 && !blank.energy.personal);
const weighed = person({ birthYear: 2000, heightCm: 175 });
weighed.body.push({ ...row(), day: day(0), weightKg: 68 }, { ...row(), day: day(9), weightKg: 70 });
check('weight comes from the newest body entry', timeline(weighed, day(10)).today.weightKg === 70 && timeline(weighed, day(10)).today.missing.length === 0);
check('an older week keeps the weight of its time', timeline(weighed, day(10)).on(day(3)).weightKg === 68);

// ---- Switched off and the time before the start ----
const offGoals = timeline(person({ weightKg: 60, autoGoals: false, waterGoalMl: 2750 }), day(2)).today;
check('switched off: the fixed profile goals apply', !offGoals.auto && offGoals.waterMl === 2750 && offGoals.pushups === 0 && offGoals.questFactor === 1);
const late = timeline(person({ weightKg: 60 }), day(20), day(14));
check('days before the start keep the old fixed goals, later days are automatic', !late.on(day(13)).auto && late.on(day(13)).waterMl === 2500 && late.on(day(14)).auto);

// ---- Progression over 8 weeks ----
const runWeeks = (data: AppData, weeks: number, perDay: (d: DayKey, week: number, tl: GoalTimeline) => void) => {
  const levels: number[][] = [];
  for (let w = 0; w < weeks; w++) {
    for (let i = 0; i < 7; i++) {
      const d = day(w * 7 + i);
      perDay(d, w, timeline(data, d));
    }
    const l = timeline(data, day(w * 7 + 7)).today.levels;
    levels.push([l.water, l.protein, l.push, l.quest]);
  }
  return levels;
};

// Someone who reaches everything every day.
const eager = person({ birthYear: 2012, heightCm: 160, weightKg: 50, sex: 'm' });
const waterSeen: number[] = [];
const up = runWeeks(eager, 8, (d, _w, tl) => {
  const g = tl.today;
  if (!g.trainingDay) waterSeen.push(g.waterMl);
  drink(eager, d, g.waterMl);
  eat(eager, d, g.proteinG);
  if (g.pushups > 0) train(eager, d, Math.max(20, g.pushups));
});
check('reached all week: water, protein and push-ups rise one step a week', up[0]!.slice(0, 3).join() === '1,1,1' && up[1]!.slice(0, 3).join() === '2,2,2', up.map((l) => l.join('')).join(' '));
check('rise stops at the upper limit', up[7]!.slice(0, 3).every((l) => l === GOALS.levels.max));
check('water never jumps: at most one step between weeks', waterSeen.every((v, i) => i === 0 || Math.abs(v - waterSeen[i - 1]!) <= GOALS.water.stepMl), [...new Set(waterSeen)].join(' '));
const eagerEnd = timeline(eager, day(56)).today;
check('minor: raised water stays below the ceiling', eagerEnd.waterMl - (eagerEnd.trainingDay ? GOALS.water.trainingBonusMl : 0) <= GOALS.water.minorMaxMl, eagerEnd.waterMl);
check('minor: raised protein stays at or below 1.6 g/kg', eagerEnd.proteinG <= 50 * GOALS.protein.minorMaxPerKg, eagerEnd.proteinG);
check('raised goals say why', eagerEnd.why.water === 'raised' && eagerEnd.why.protein === 'raised' && eagerEnd.why.push === 'raised');
check('quests that are mostly left undone get smaller, within the limit', eagerEnd.questFactor < 1 && eagerEnd.questFactor >= 1 + GOALS.levels.min * GOALS.quest.step - 1e-9, eagerEnd.questFactor.toFixed(2));

// Someone who does every quest: training, plank, meals, weight, water, rest check-in.
const keen = person({ birthYear: 2012, heightCm: 160, weightKg: 50, sex: 'm' });
const keenLevels = runWeeks(keen, 6, (d, _w, tl) => {
  const g = tl.today;
  drink(keen, d, g.waterMl);
  for (const meal of ['breakfast', 'lunch', 'dinner'] as const) keen.food.push({ ...row(), day: d, at: 0, foodId: 'x', grams: 100, meal, name: 'x', snapshot: { kcal: 400, protein: g.proteinG, carbs: 10, fat: 5 } });
  keen.body.push({ ...row(), day: d, weightKg: 50 });
  if (g.pushups > 0) {
    train(keen, d, 60);
    keen.sets.push({ ...row(), day: d, at: 0, exerciseId: 'plank', seconds: 240, source: 'player' });
  } else {
    keen.checkins.push({ ...row(), day: d, kind: 'rest' });
    keen.sessions.push({ ...row(), day: d, startedAt: 0, endedAt: 1, templateId: 'mobility', title: 'x', activeSeconds: 900, kcal: 20, completed: true });
    keen.sets.push({ ...row(), day: d, at: 0, exerciseId: 'pushup_std', reps: 40, source: 'camera', validReps: 40, quality: 90 });
  }
});
const keenEnd = timeline(keen, day(42)).today;
check('quests done most days: the quests grow step by step up to the limit', keenLevels[0]![3] === 1 && keenLevels[1]![3] === 2 && keenLevels[5]![3] === GOALS.levels.max && Math.abs(keenEnd.questFactor - (1 + GOALS.levels.max * GOALS.quest.step)) < 1e-9, keenLevels.map((l) => l[3]).join(' '));

// The same person then misses everything for 8 weeks (tracks, but far below).
const down = runWeeks(eager, 8, (d, w) => {
  const real = addDays(d, 56);
  void w;
  drink(eager, real, 500);
  eat(eager, real, 10);
});
// runWeeks reads the levels relative to START, so read them again at the real dates.
const downLevels = Array.from({ length: 8 }, (_, w) => timeline(eager, day(56 + w * 7 + 7)).today.levels);
void down;
check('missed all week: goals come back one step a week', downLevels[0]!.water === GOALS.levels.max - 1 && downLevels[1]!.water === GOALS.levels.max - 2, downLevels.map((l) => `${l.water}${l.protein}${l.push}`).join(' '));
check('fall stops at the lower limit', downLevels[7]!.water === GOALS.levels.min && downLevels[7]!.protein === GOALS.levels.min && downLevels[7]!.push === GOALS.levels.min);
const low = timeline(eager, day(112)).today;
check('lowered goals keep their floors', low.waterMl - (low.trainingDay ? GOALS.water.trainingBonusMl : 0) >= GOALS.water.minMl && low.proteinG >= 50 * GOALS.protein.minPerKg && low.pushups >= 0, `${low.waterMl} ml, ${low.proteinG} g`);
check('lowered goals say why', low.why.water === 'lowered' && low.why.protein === 'lowered');

// Mixed weeks do nothing, a week away brings raised goals back.
const steady = person({ birthYear: 1995, heightCm: 178, weightKg: 75, sex: 'm' });
const mixed = runWeeks(steady, 4, (d, _w, tl) => {
  const reach = tl.today.trainingDay;
  drink(steady, d, reach ? tl.today.waterMl : tl.today.waterMl - 600);
});
check('three of seven days reached: the goal stays where it is', mixed.every((l) => l[0] === 0), mixed.map((l) => l[0]).join(' '));
const away = person({ weightKg: 70 });
runWeeks(away, 3, (d, _w, tl) => drink(away, d, tl.today.waterMl));
const before = timeline(away, day(21)).today.levels.water;
const after = timeline(away, day(21 + 21)).today.levels.water;
check('weeks without any entry: raised goals step back, never below the base', before === 3 && after === 0, `${before} -> ${after}`);
const notTracking = person({ weightKg: 70 });
runWeeks(notTracking, 3, (d, _w, tl) => (tl.today.pushups > 0 ? train(notTracking, d, 30) : undefined));
check('not tracking water does not lower the water goal', timeline(notTracking, day(21)).today.levels.water === 0);

// Push-ups and quests follow the performance.
const strong = person({ weightKg: 70, startMaxPushups: 40 });
const weak = person({ weightKg: 70, startMaxPushups: 8 });
check('extra push-ups grow with the best set', timeline(strong, day(2)).today.pushups === 20 && timeline(weak, day(2)).today.pushups === 5 && timeline(strong, day(1)).today.pushups === 0, `${timeline(strong, day(2)).today.pushups}/${timeline(weak, day(2)).today.pushups}`);
train(weak, day(0), 16);
check('a new best raises the goal of the following days', timeline(weak, day(2)).today.pushups === 10);
check('extra push-ups are capped', timeline(person({ weightKg: 70, startMaxPushups: 190 }), day(2)).today.pushups === GOALS.push.max);

// Energy moves slowly when the activity changes.
const mover = person({ birthYear: 1990, heightCm: 180, weightKg: 80, sex: 'm' });
const kcalSeen: number[] = [];
for (let w = 0; w < 8; w++) {
  for (let i = 0; i < 7; i++) if (w >= 2) train(mover, day(w * 7 + i), 20);
  kcalSeen.push(timeline(mover, day(w * 7 + 6)).today.energy.kcal!);
}
const maxJump = Math.max(...kcalSeen.map((v, i) => (i ? Math.abs(v - kcalSeen[i - 1]!) : 0)));
check('energy: daily training raises the need, at most about 100 kcal a week', kcalSeen[7]! > kcalSeen[0]! && maxJump <= 100, kcalSeen.join(' '));

// Stability: the same history always gives the same goals, and old weeks do not change when new entries arrive.
const a = timeline(eager, day(40)).on(day(20));
const b = timeline(eager, day(110)).on(day(20));
check('goals of a past week do not change later', a.waterMl === b.waterMl && a.proteinG === b.proteinG && a.pushups === b.pushups && a.questFactor === b.questFactor);
check('goals are deterministic', JSON.stringify(timeline(eager, day(60)).today) === JSON.stringify(timeline(eager, day(60)).today));

// Whole app: derived values carry the goals, XP of days before the start stays as it was.
const app = person({ birthYear: 2012, heightCm: 160, weightKg: 50, sex: 'm', waterGoalMl: 2500 });
for (let i = 0; i < 14; i++) {
  if (i % 2 === 0) train(app, day(i), 15);
  drink(app, day(i), 2500);
}
const d1 = computeDerived(app, [], day(14));
const d2 = computeDerived({ ...app, profile: { ...app.profile, autoGoals: false } }, [], day(14));
check('history before the start: same XP with and without automatic goals', d1.xp.total === d2.xp.total && d1.stats.waterGoalDays === d2.stats.waterGoalDays, `${d1.xp.total} / ${d2.xp.total}`);
const todayReal = '2027-01-20' as DayKey;
const fresh = person({ birthYear: 2012, heightCm: 160, weightKg: 50, sex: 'm' });
for (let i = 1; i <= 10; i++) drink(fresh, addDays(todayReal, -i), 1800);
const d3 = computeDerived(fresh, [], todayReal);
check('after the start: derived goals are automatic and badges count days by the goal of that day', d3.goals.auto && d3.goals.waterMl < 2500 && d3.stats.waterGoalDays > 0, `${d3.goals.waterMl} ml, ${d3.stats.waterGoalDays} days`);
check('week start is a Monday in the timeline', weekStart(day(3)) === START);
check('energyTargets without the automatic values is unchanged for minors (no kcal)', energyTargets(kid.profile, 45, 2026).kcal === undefined);

console.log(failed ? `\n${failed} FAILED` : '\nall goal checks passed');
if (failed) process.exit(1);
