/**
 * Checks the quests: a deterministic board per day, gentle rest days, only quests the data can back, targets that follow the size
 * factor, every quest solvable with real entries, nothing changing while the day goes on, old days judged as before, rewards
 * (Funken by level, finished days, chain, weekly series) and old data shapes. Run: npm run simulate:quests
 */
import { defaultPlan, defaultProfile } from '../src/data/defaults';
import { addDays, weekStart, weekday } from '../src/domain/dates';
import { computeDerived } from '../src/domain/derived';
import { EXERCISES } from '../src/domain/exercises';
import {
  QUESTS_SINCE,
  dailyQuestIds,
  dailyQuests,
  dayValues,
  indexByDay,
  targetFor,
  type DayValues,
  type Quest,
  type QuestContext,
  type QuestId,
} from '../src/domain/quests';
import { QUEST_AREAS, QUEST_LEVELS, type QuestKind, type QuestLevel } from '../src/domain/quest-data';
import { SIDE_QUESTS, dailyBoard, questEnv } from '../src/domain/quest-board';
import { POOL, newExerciseCandidates, poolEntry, pyramidSteps, weakGroupBefore, focusMuscles, type QuestEnv } from '../src/domain/quest-pool';
import { CHAIN_EXTRA_MAX, DAY_DONE_FUNKEN, LEVEL_FUNKEN, MAIN_FUNKEN, SERIES, dayDoneFunken, questFunken, seriesFunken } from '../src/domain/quest-rewards';
import { computeStats } from '../src/domain/stats';
import { GAME } from '../src/domain/gamification.config';
import { kinds as kindText, quests as questText } from '../src/i18n/quests.v3.de';
import { hashString, seededRandom } from '../src/domain/util';
import type { AppData, DayKey, DayPlanType, FocusId, Profile } from '../src/domain/types';

let failed = 0;
const check = (name: string, ok: boolean, detail: string | number = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== '' ? `  (${detail})` : ''}`);
};

// ---- Fixtures ----
let seq = 0;
let tick = 0;
const row = () => ({ id: `r${++seq}`, createdAt: seq, updatedAt: seq });
const ts = (day: DayKey, hour = 12, minute = 0) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, hour, minute).getTime();
};

function person(patch: Partial<Profile> = {}): AppData {
  const start = '2026-01-05' as DayKey; // a Monday
  return {
    profile: { ...defaultProfile(0), name: 'Test', startMaxPushups: 12, weightKg: 60, ...patch },
    plan: { ...defaultPlan([0, 2, 4], 0), programStart: start, trainingDaysHistory: [{ from: addDays(start, -60), days: [0, 2, 4] }] },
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

const D0 = '2026-12-23' as DayKey; // a Wednesday after the switch
const SAT = '2026-12-26' as DayKey;
check('fixtures: D0 is a Wednesday, SAT a Saturday, both after the switch', weekday(D0) === 2 && weekday(SAT) === 5 && D0 >= QUESTS_SINCE);

function addSet(data: AppData, day: DayKey, exerciseId: string, extra: Record<string, unknown> = {}) {
  data.sets.push({ ...row(), day, at: ts(day, 10) + ++tick * 1000, exerciseId, source: 'camera', ...extra } as AppData['sets'][number]);
}
const cameraPush = (data: AppData, day: DayKey, reps: number, extra: Record<string, unknown> = {}) =>
  addSet(data, day, 'pushup_std', { reps, validReps: reps, quality: 88, ...extra });

/** Ten weeks of training before `until`: camera push-ups with rep times, planks, core, a weekly run, never legs or back. */
function rich(until: DayKey, patch: Partial<Profile> = {}): AppData {
  const data = person(patch);
  for (let back = 70; back >= 1; back--) {
    const day = addDays(until, -back);
    const wd = weekday(day);
    if (wd === 0 || wd === 2 || wd === 4) {
      const reps = 14 + (wd === 2 ? 4 : 0);
      cameraPush(data, day, reps, { repTimes: Array.from({ length: reps }, (_, i) => (i + 1) * 2200) });
      cameraPush(data, day, 10);
      addSet(data, day, 'plank', { seconds: 50, source: 'manual' });
      addSet(data, day, 'crunch', { reps: 15, source: 'manual' });
    }
    if (wd === 5) data.cardio.push({ ...row(), day, startedAt: ts(day, 9), endedAt: ts(day, 10), kind: 'run', distanceM: 3000, movingSeconds: 1500, kcal: 250, source: 'gps' });
  }
  return data;
}

const ctxOf = (type: DayPlanType, patch: Partial<QuestContext> = {}): QuestContext => ({ max: 20, dayType: type, foodEnabled: true, ...patch });
const implausibleOf = (data: AppData) => computeStats(data).implausibleSets;
const boardOf = (data: AppData, day: DayKey, ctx: QuestContext) => dailyBoard(data, indexByDay(data), day, ctx, implausibleOf(data));
const envOf = (data: AppData, day: DayKey, ctx: QuestContext): QuestEnv => questEnv(data, indexByDay(data), day, ctx, implausibleOf(data));
/** Everything about a quest that must not move during the day. */
const shape = (quests: readonly Quest[]) => JSON.stringify(quests.map((q) => [q.id, q.level, q.main, q.target, q.arg, q.area, q.funken]));

// ---- A. Days before the switch are judged as before ----
{
  // The first version, frozen: the three quests per day and their goals.
  const round5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);
  const refTarget = (id: QuestId, ctx: QuestContext, data: AppData) => {
    const m = Math.max(3, ctx.max);
    const f = ctx.goals?.questFactor ?? 1;
    switch (id) {
      case 'pushTotal': return round5(Math.min(200, m * 2.5 * f));
      case 'pushLight': return round5(Math.min(40, m * 0.8 * f));
      case 'plankTotal': return Math.round(((m < 15 ? 60 : m < 40 ? 120 : 180) * f) / 10) * 10;
      case 'moveMinutes': return ctx.dayType === 'rest' || ctx.dayType === 'mobility' ? 10 : Math.min(40, Math.max(15, round5(20 * f)));
      case 'protein': return ctx.goals?.proteinG ?? 90;
      case 'water': return ctx.goals?.waterMl ?? data.profile.waterGoalMl;
      case 'logMeals': return 3;
      default: return 1;
    }
  };
  const refIds = (day: DayKey, ctx: QuestContext): QuestId[] => {
    const rest = ctx.dayType === 'rest' || ctx.dayType === 'mobility';
    const training: QuestId[] = rest ? ['mobility', 'pushLight', 'moveMinutes'] : ['pushTotal', 'plankTotal', 'moveMinutes', 'quality'];
    const care: QuestId[] = ctx.foodEnabled ? ['protein', 'water', 'logMeals', 'weigh'] : ['water', 'weigh', 'mobility'];
    const rand = seededRandom(hashString(day));
    const take = (pool: QuestId[], used: Set<QuestId>): QuestId => {
      const free = pool.filter((q) => !used.has(q));
      const id = free[Math.floor(rand() * free.length)] ?? 'water';
      used.add(id);
      return id;
    };
    const used = new Set<QuestId>();
    return [take(training, used), take(care, used), take([...training, ...care], used)];
  };
  const refValue = (v: DayValues, id: QuestId) =>
    ({ pushTotal: v.pushups, pushLight: v.pushups, plankTotal: v.plankSec, moveMinutes: v.moveMin, protein: v.protein, water: v.water, logMeals: v.meals, mobility: v.mobility, quality: v.quality, weigh: v.weigh })[id];

  const data = rich('2026-12-10' as DayKey);
  data.water.push({ ...row(), day: '2026-12-05', ml: 3000 });
  data.body.push({ ...row(), day: '2026-12-06', weightKg: 60 });
  data.checkins.push({ ...row(), day: '2026-12-07', kind: 'rest' });
  const index = indexByDay(data);
  const implausible = implausibleOf(data);
  let same = 0;
  let total = 0;
  for (let i = 0; i < 260; i++) {
    const day = addDays('2026-04-01' as DayKey, i);
    if (day >= QUESTS_SINCE) break;
    for (const type of ['push', 'rest', 'run', 'mobility', 'core'] as DayPlanType[]) {
      for (const foodEnabled of [true, false]) {
        for (const factor of [0.82, 1, 1.24]) {
          const ctx: QuestContext = { max: 16, dayType: type, foodEnabled, goals: { proteinG: 85, waterMl: 2400, questFactor: factor } };
          const now = dailyQuests(data, index, day, ctx, implausible);
          const values = dayValues(index, day, implausible);
          const old = refIds(day, ctx).map((id) => ({ id, target: refTarget(id, ctx, data), progress: refValue(values, id) }));
          total++;
          if (
            now.length === 3 &&
            now.every((q, k) => q.id === old[k]!.id && q.target === old[k]!.target && q.progress === old[k]!.progress && q.done === q.progress >= q.target && q.area === undefined) &&
            dailyQuestIds(day, ctx).join() === old.map((o) => o.id).join()
          )
            same++;
        }
      }
    }
  }
  check('days before the switch: the same three quests, targets and progress as in the first version', same === total && total > 1000, `${same}/${total}`);
  check('the switch day is today or earlier, so the new board shows today', QUESTS_SINCE <= '2026-12-18');
  check('the old target of the movement ring is unchanged', targetFor('moveMinutes', ctxOf('push'), data) === 20 && targetFor('moveMinutes', ctxOf('rest'), data) === 10);
}

// ---- B. Deterministic, varied, the right size ----
{
  const data = rich(D0);
  const index = indexByDay(data);
  const implausible = implausibleOf(data);
  let same = true;
  const seen = new Map<QuestKind, number>();
  const areas = new Set<string>();
  let sizeOk = true;
  let mainOk = true;
  let distinct = true;
  const first = new Map<DayKey, string>();
  const days = Array.from({ length: 90 }, (_, i) => addDays(D0, i));
  for (const day of days) {
    for (const type of ['push', 'rest', 'run', 'core', 'body', 'hiit', 'mobility'] as DayPlanType[]) {
      const ctx = ctxOf(type);
      const a = dailyBoard(data, index, day, ctx, implausible);
      const b = dailyBoard(data, indexByDay(data), day, ctx, implausibleOf(data));
      if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
      const rest = type === 'rest' || type === 'mobility';
      if (a.length !== 1 + (rest ? SIDE_QUESTS.rest : SIDE_QUESTS.training)) sizeOk = false;
      if (a.filter((q) => q.main).length !== 1 || !a[0]!.main) mainOk = false;
      if (new Set(a.map((q) => q.id)).size !== a.length) distinct = false;
      if (type === 'push') {
        first.set(day, a.map((q) => q.id).join());
        for (const q of a) {
          seen.set(q.id, (seen.get(q.id) ?? 0) + 1);
          areas.add(q.area!);
        }
      }
    }
  }
  check('the board of a day is the same every time it is built (also from a fresh index)', same);
  check('a main quest first, three quests on rest days and four on training days besides it, no kind twice', sizeOk && mainOk && distinct);
  check('over 90 push days at least 22 different quests turn up', seen.size >= 22, `${seen.size} of ${POOL.length}`);
  check('every area comes up', QUEST_AREAS.every((a) => areas.has(a)), [...areas].join());
  const top = Math.max(...seen.values());
  check('no quest takes more than half of the days', top <= 45, `most frequent ${top} of 90`);
  check('the days differ from each other', new Set(first.values()).size >= 60, `${new Set(first.values()).size} different boards`);
  const quick = Date.now();
  for (let i = 0; i < 200; i++) dailyBoard(data, index, addDays(D0, i % 60), ctxOf('push'), implausible);
  check('a board is fast to build', Date.now() - quick < 1500, `${Date.now() - quick} ms for 200`);
}

// ---- C. Rest days stay gentle ----
{
  const data = rich(D0);
  const index = indexByDay(data);
  const implausible = implausibleOf(data);
  let heavy = 0;
  let hard = 0;
  let checked = 0;
  for (let i = 0; i < 200; i++) {
    const day = addDays(D0, i);
    for (const type of ['rest', 'mobility'] as DayPlanType[]) {
      for (const q of dailyBoard(data, index, day, ctxOf(type), implausible)) {
        checked++;
        const entry = poolEntry(q.id)!;
        if (!entry.restLevels) heavy++;
        if (q.level === 'hard' && entry.kind !== 'waterSeries') hard++;
        else if (entry.restLevels && !entry.restLevels.includes(q.level!)) heavy++;
      }
    }
  }
  check('rest and mobility days never get a heavy quest (push volume, plank, pyramid, tempo, form, record, weak spot ...)', heavy === 0, `${checked} quests looked at`);
  check('rest days never get a hard level (except counting drinks)', hard === 0);
  const heavyKinds = POOL.filter((d) => !d.restLevels).map((d) => d.kind);
  check('the heavy kinds are exactly those without a rest level', ['pushTotal', 'plankTotal', 'plankHold', 'pyramid', 'tempo', 'formMaster', 'beatWeek', 'weakSpot', 'recordTry', 'doubleDay', 'varietyDay'].every((k) => heavyKinds.includes(k as QuestKind)), heavyKinds.join());
  const restDay = boardOf(data, D0, ctxOf('rest'));
  check('a rest day has something easy', restDay.some((q) => q.level === 'easy') && restDay.length === 1 + SIDE_QUESTS.rest);
}

// ---- D. Only quests the data can back ----
{
  const none = person();
  const index = indexByDay(none);
  const implausible = implausibleOf(none);
  const need: QuestKind[] = ['tempo', 'formMaster', 'beatWeek', 'weakSpot', 'recordTry', 'wayKm', 'longSession', 'doubleDay', 'plankHold'];
  let bad = 0;
  let offered = 0;
  for (let i = 0; i < 120; i++) {
    for (const type of ['push', 'rest', 'run'] as DayPlanType[]) {
      for (const q of dailyBoard(none, index, addDays(D0, i), { ...ctxOf(type), max: 0 }, implausible)) {
        offered++;
        if (need.includes(q.id)) bad++;
      }
    }
  }
  check('no data at all: nothing that needs a camera, a plank, a run, weeks of history or a record', bad === 0 && offered > 0, `${offered} offered`);
  check('no data at all: still a full board every day', dailyBoard(none, index, D0, ctxOf('push'), implausible).length >= 4);

  const noFood = rich(D0, { foodEnabled: false });
  let food = 0;
  for (let i = 0; i < 120; i++) for (const q of dailyBoard(noFood, indexByDay(noFood), addDays(D0, i), { ...ctxOf('push'), foodEnabled: false }, implausibleOf(noFood))) if (['protein', 'proteinMeals', 'logMeals'].includes(q.id)) food++;
  check('food switched off: no food quest', food === 0);
  let withFood = 0;
  const fed = rich(D0);
  for (let i = 0; i < 60; i++) for (const q of dailyBoard(fed, indexByDay(fed), addDays(D0, i), ctxOf('push'), implausibleOf(fed))) if (q.area === 'essen') withFood++;
  check('food switched on: food quests come up', withFood > 20, `${withFood} in 60 days`);

  const minor = rich(D0, { birthYear: 2013, calorieMode: 'cut', kcalTargetOverride: 1200 });
  let weighs = 0;
  const kcalKinds = POOL.filter((d) => /kcal|calorie|diet|weight/i.test(d.kind)).length;
  for (let i = 0; i < 200; i++) for (const q of dailyBoard(minor, indexByDay(minor), addDays(D0, i), ctxOf('push'), implausibleOf(minor))) if (q.id === 'weigh') weighs++;
  check('a minor gets no weighing quest and the pool has no calorie or weight-loss quest at all', weighs === 0 && kcalKinds === 0);
  const adult = rich(D0, { birthYear: 1990 });
  let adultWeighs = 0;
  for (let i = 0; i < 400; i++) for (const q of dailyBoard(adult, indexByDay(adult), addDays(D0, i), ctxOf('rest'), implausibleOf(adult))) if (q.id === 'weigh') adultWeighs++;
  check('an adult sees the weighing quest now and then', adultWeighs > 0, `${adultWeighs} in 400 days`);

  // The camera: a camera history is needed.
  const noCamera = rich(D0);
  noCamera.sets = noCamera.sets.map((s) => ({ ...s, source: 'manual' as const, repTimes: undefined, quality: undefined }));
  let cameraQuests = 0;
  for (let i = 0; i < 120; i++) for (const q of dailyBoard(noCamera, indexByDay(noCamera), addDays(D0, i), ctxOf('push'), implausibleOf(noCamera))) if (q.id === 'tempo' || q.id === 'formMaster') cameraQuests++;
  check('without a camera set in the history: no tempo and no form quest', cameraQuests === 0);
  const timed = rich(D0);
  let timedQuests = 0;
  for (let i = 0; i < 120; i++) for (const q of dailyBoard(timed, indexByDay(timed), addDays(D0, i), ctxOf('push'), implausibleOf(timed))) if (q.id === 'tempo' || q.id === 'formMaster') timedQuests++;
  check('with camera sets in the history: they come up', timedQuests > 5, `${timedQuests}`);
  // The very first camera set of the day must not make the quest appear that same day.
  const firstCamera = person();
  const before = boardOf(firstCamera, D0, ctxOf('push')).map((q) => q.id).join();
  cameraPush(firstCamera, D0, 12, { repTimes: Array.from({ length: 12 }, (_, i) => (i + 1) * 2000) });
  check('the first camera set of a day does not change that day\'s quests', boardOf(firstCamera, D0, ctxOf('push')).map((q) => q.id).join() === before);

  let early = 0;
  let earlyWrong = 0;
  for (let i = 0; i < 140; i++) {
    const day = addDays(D0, i);
    for (const q of dailyBoard(none, indexByDay(none), day, ctxOf('rest'), implausible)) if (q.id === 'earlyBird') (weekday(day) >= 5 ? early++ : earlyWrong++);
  }
  check('the early start is offered on weekends only', earlyWrong === 0 && early > 0, `${early} weekend days`);
}

// ---- E. Levels and the size factor ----
{
  const data = rich(D0);
  const grows: string[] = [];
  const built = (day: DayKey, factor: number, level: QuestLevel, kind: QuestKind, rest = false) => {
    const ctx = ctxOf(rest ? 'rest' : 'push', { goals: { proteinG: 90, waterMl: 2400, questFactor: factor } });
    const env = envOf(data, day, ctx);
    const def = poolEntry(kind)!;
    const info = def.offer(env);
    return info === undefined ? undefined : def.build(env, info, level);
  };
  let ordered = true;
  let offeredKinds = 0;
  for (const def of POOL) {
    const day = def.kind === 'earlyBird' ? SAT : D0;
    const env = envOf(data, day, ctxOf('push'));
    if (def.offer(env) === undefined) continue;
    offeredKinds++;
    const targets = def.levels.map((l) => built(day, 1, l, def.kind)!.target);
    for (let i = 1; i < targets.length; i++) if (targets[i]! < targets[i - 1]!) ordered = false;
  }
  check('on a rich history nearly everything is offered (the rest needs a weekend or a weak spot to be absent)', offeredKinds >= POOL.length - 3, `${offeredKinds} of ${POOL.length}`);
  check('a harder level never asks for less', ordered);
  const wantsFactor: QuestKind[] = ['pushTotal', 'pushLight', 'plankTotal', 'plankHold', 'pyramid', 'tempo', 'moveMinutes', 'wayKm', 'longSession', 'stretch'];
  for (const kind of wantsFactor) {
    for (const level of poolEntry(kind)!.levels) {
      const low = built(D0, 0.82, level, kind);
      const mid = built(D0, 1, level, kind);
      const high = built(D0, 1.24, level, kind);
      if (!low || !mid || !high) continue;
      if (!(low.target <= mid.target && mid.target <= high.target)) grows.push(`${kind}/${level}: ${low.target} ${mid.target} ${high.target}`);
    }
  }
  check('targets follow the size factor (never smaller with a bigger factor)', grows.length === 0, grows.join('; '));
  const size = (k: QuestKind, factor: number) => {
    const b = built(D0, factor, 'normal', k)!;
    // The pyramid keeps its number of steps, only the steps grow.
    return k === 'pyramid' ? b.arg!.step! : b.target;
  };
  const moved = (['pushTotal', 'plankTotal', 'pyramid', 'moveMinutes', 'wayKm', 'stretch', 'tempo'] as QuestKind[]).every((k) => size(k, 1.24) > size(k, 0.82));
  check('and for the main ones it really moves between a low and a high factor', moved);
  const small = envOf(data, D0, { ...ctxOf('push'), max: 6 });
  const big = envOf(data, D0, { ...ctxOf('push'), max: 60 });
  const t = (env: QuestEnv, kind: QuestKind) => poolEntry(kind)!.build(env, poolEntry(kind)!.offer(env)!, 'normal').target;
  check('targets follow the maximum of the user', t(small, 'pushTotal') < t(big, 'pushTotal') && t(small, 'pyramid') <= t(big, 'pyramid') && t(small, 'tempo') < t(big, 'tempo') && t(small, 'pushLight') < t(big, 'pushLight'));
  check('the normal level of the first quests matches the old size', built(D0, 1, 'normal', 'pushTotal')!.target === 50 && built(D0, 1, 'normal', 'moveMinutes')!.target === 20 && built(D0, 1, 'normal', 'plankTotal')!.target === 120);
  check('the main one is never empty: every target is above zero at every level', POOL.every((d) => d.levels.every((l) => { const b = built(d.kind === 'earlyBird' ? SAT : D0, 1, l, d.kind); return b === undefined || b.target > 0; })));
  // The pyramid.
  check('pyramid steps go up and down', pyramidSteps(3, 3).join() === '3,6,9,6,3' && pyramidSteps(2, 4).join() === '2,4,6,8,6,4,2' && pyramidSteps(1, 2).join() === '1,2,1');
}

// ---- F. Every quest of the pool has text, an area and a progress function ----
{
  const data = rich(D0);
  const kindsInPool = new Set(POOL.map((d) => d.kind));
  check('every quest of the pool is only there once', kindsInPool.size === POOL.length);
  check('every quest has a title and a text', POOL.every((d) => kindText[d.kind]?.title && typeof kindText[d.kind]?.what === 'function'));
  check('every quest has an area with a name and levels that exist', POOL.every((d) => QUEST_AREAS.includes(d.area) && questText.areas[d.area] && d.levels.length > 0 && d.levels.every((l) => QUEST_LEVELS.includes(l))));
  check('levels have names', QUEST_LEVELS.every((l) => questText.levels[l]));
  let texts = true;
  let progressOk = true;
  let targetsOk = true;
  for (const def of POOL) {
    for (const rest of [false, true]) {
      const levels = rest ? def.restLevels ?? [] : def.levels;
      const day = def.kind === 'earlyBird' ? SAT : D0;
      const env = envOf(data, day, ctxOf(rest ? 'rest' : 'push'));
      const info = def.offer(env);
      if (info === undefined) continue;
      for (const level of levels) {
        const spec = { ...def.build(env, info, level), level };
        if (!(spec.target > 0)) targetsOk = false;
        const measured = def.measure(env, spec);
        if (!Number.isFinite(measured.progress) || measured.progress < 0) progressOk = false;
        const quest: Quest = { id: def.kind, target: spec.target, progress: measured.progress, done: false, area: def.area, level, arg: spec.arg, parts: measured.parts };
        const k = kindText[def.kind];
        const what = k.what(quest);
        const count = k.count?.(quest);
        if (!what || what.includes('undefined') || what.includes('NaN') || (count !== undefined && (count.includes('undefined') || count.includes('NaN')))) texts = false;
      }
    }
  }
  check('every quest asks for something above zero at every level', targetsOk);
  check('every quest has a progress function that gives a number', progressOk);
  check('the texts of all quests and levels render without holes', texts);
  check('the sheet texts exist', Boolean(questText.sheet && questText.series && questText.funken(1) === '+1 Funke' && questText.funken(4) === '+4 Funken'));
}

// ---- G. Every quest can be solved with real entries, and nothing moves while the day goes on ----
function solve(data: AppData, q: Quest, day: DayKey, ctx: QuestContext) {
  const arg = q.arg ?? {};
  const at = (h: number) => ts(day, h) + ++tick * 1000;
  switch (q.id) {
    case 'pushTotal':
    case 'pushLight':
    case 'beatWeek':
    case 'recordTry':
      return cameraPush(data, day, Math.ceil(q.target));
    case 'pyramid':
      return pyramidSteps(arg.step ?? 1, arg.height ?? 2).forEach((reps) => cameraPush(data, day, reps));
    case 'tempo': {
      const reps = Math.ceil(q.target);
      return cameraPush(data, day, reps, { repTimes: Array.from({ length: reps }, (_, i) => Math.round(((i + 1) * (arg.seconds ?? 60) * 800) / reps)) });
    }
    case 'formMaster':
      return cameraPush(data, day, arg.reps ?? 5, { quality: Math.min(100, q.target) });
    case 'plankTotal':
    case 'plankHold':
      return addSet(data, day, 'plank', { seconds: Math.ceil(q.target), source: 'manual' });
    case 'weakSpot': {
      const muscles = focusMuscles(arg.group as FocusId);
      const ex = EXERCISES.find((e) => e.family !== 'mobility' && e.family !== 'cardio' && !e.needs?.length && e.measure === 'reps' && e.muscles.some((m) => muscles.includes(m)))!;
      for (let i = 0; i < q.target; i++) addSet(data, day, ex.id, { reps: 10, source: 'manual' });
      return;
    }
    case 'moveMinutes':
      return void data.sessions.push({ ...row(), day, startedAt: at(11), endedAt: at(12), templateId: 'push', title: 'x', activeSeconds: Math.ceil(q.target * 60) + 1, kcal: 100, completed: true });
    case 'wayKm':
      return void data.cardio.push({ ...row(), day, startedAt: at(16), endedAt: at(17), kind: 'run', distanceM: q.target * 1000 + 10, movingSeconds: Math.max(600, q.target * 420), kcal: 100, source: 'gps' });
    case 'longSession':
      return void data.cardio.push({ ...row(), day, startedAt: at(16), endedAt: at(17), kind: 'walk', distanceM: 1500, movingSeconds: Math.ceil(q.target * 60) + 1, kcal: 100, source: 'gps' });
    case 'protein':
      return void data.food.push({ ...row(), day, at: at(13), foodId: 'x', grams: Math.ceil(q.target), meal: 'lunch', name: 'x', snapshot: { kcal: 200, protein: 100, carbs: 0, fat: 0 } });
    case 'proteinMeals':
    case 'logMeals':
      return (['breakfast', 'lunch', 'dinner', 'snack'] as const)
        .slice(0, q.target)
        .forEach((meal) => data.food.push({ ...row(), day, at: at(13), foodId: 'x', grams: 100, meal, name: 'x', snapshot: { kcal: 200, protein: 25, carbs: 0, fat: 0 } }));
    case 'water':
      return void data.water.push({ ...row(), day, ml: Math.ceil(q.target) });
    case 'waterSeries':
      for (let i = 0; i < q.target; i++) data.water.push({ ...row(), day, ml: 200 });
      return;
    case 'newExercise': {
      const env = envOf(data, day, ctx);
      const pool = newExerciseCandidates(env, env.rest);
      const chosen = [pool.find((e) => e.id === arg.exercise), ...pool].filter((e, i, all) => e && all.indexOf(e) === i).slice(0, Math.ceil(q.target));
      for (const ex of chosen) addSet(data, day, ex!.id, ex!.measure === 'seconds' ? { seconds: 30, source: 'manual' } : { reps: 8, source: 'manual' });
      return;
    }
    case 'doubleDay':
      for (let i = 0; i < (arg.sets ?? 1); i++) addSet(data, day, 'pushup_knee', { reps: 8, source: 'manual' });
      return void data.cardio.push({ ...row(), day, startedAt: at(17), endedAt: at(18), kind: 'run', distanceM: 2000, movingSeconds: (arg.minutes ?? 5) * 60 + 5, kcal: 100, source: 'gps' });
    case 'stretch':
      return void data.sessions.push({ ...row(), day, startedAt: at(19), endedAt: at(20), templateId: 'mobility', title: 'x', activeSeconds: Math.ceil(q.target), kcal: 20, completed: true });
    case 'mobility':
      return void data.checkins.push({ ...row(), day, kind: 'mobility' });
    case 'weigh':
      return void data.body.push({ ...row(), day, weightKg: 60 });
    case 'varietyDay': {
      const list = ['pushup_knee', 'crunch', 'squat', 'superman'];
      for (const id of list.slice(0, q.target)) addSet(data, day, id, { reps: 8, source: 'manual' });
      if (q.target > list.length) data.cardio.push({ ...row(), day, startedAt: at(17), endedAt: at(18), kind: 'run', distanceM: 1000, movingSeconds: 400, kcal: 50, source: 'gps' });
      return;
    }
    case 'earlyBird':
      return void data.sets.push({ ...row(), day, at: ts(day, 7, 30), exerciseId: 'pushup_knee', reps: 6, source: 'manual' });
    default:
      return;
  }
}

{
  let solvable = 0;
  const unsolved: string[] = [];
  const moved: string[] = [];
  const kindsSolved = new Set<QuestKind>();
  const days = [...Array.from({ length: 30 }, (_, i) => addDays(D0, i)), SAT, addDays(SAT, 7), addDays(SAT, 14)];
  for (const day of days) {
    for (const type of ['push', 'rest', 'run', 'body'] as DayPlanType[]) {
      // Ten weeks of history that end right before the day.
      const data = rich(day);
      const ctx = ctxOf(type);
      const board = boardOf(data, day, ctx);
      const empty = board.every((q) => !q.done);
      for (const q of board) solve(data, q, day, ctx);
      const after = boardOf(data, day, ctx);
      if (shape(after) !== shape(board)) moved.push(`${day}/${type}`);
      for (const q of after) {
        if (q.done) {
          solvable++;
          kindsSolved.add(q.id);
        } else unsolved.push(`${day}/${type}/${q.id}/${q.level}: ${q.progress}/${q.target}`);
      }
      if (!empty) unsolved.push(`${day}/${type}: something was done before any entry`);
    }
  }
  check('every quest on 132 boards can be finished with real entries', unsolved.length === 0 && solvable > 500, `${solvable} solved ${unsolved.slice(0, 3).join(' | ')}`);
  check('their target, level, area and reward do not move while the day goes on', moved.length === 0, moved.slice(0, 3).join(' '));
  check('the solver reached at least 22 different quests', kindsSolved.size >= 22, `${kindsSolved.size}`);
}

// ---- G2. Each quest on its own, with the numbers that matter ----
{
  const run = (kind: QuestKind, level: QuestLevel, setup: (data: AppData, day: DayKey) => void, day: DayKey = D0, patch: Partial<QuestContext> = {}) => {
    const data = rich(D0);
    setup(data, day);
    const ctx = ctxOf('push', patch);
    const env = envOf(data, day, ctx);
    const def = poolEntry(kind)!;
    const info = def.offer(env);
    const spec = { ...def.build(env, info!, level), level };
    return { spec, measured: def.measure(env, spec) };
  };
  // Pyramid in the wrong order only reaches the steps in order.
  const pyr = run('pyramid', 'normal', (d, day) => {
    for (const reps of [3, 5, 9, 6, 3]) cameraPush(d, day, reps);
  });
  const steps = pyramidSteps(pyr.spec.arg!.step!, pyr.spec.arg!.height!);
  check('pyramid: the sets are matched in order, one set per step', pyr.measured.progress >= 1 && pyr.measured.progress < pyr.spec.target, `${steps.join('-')} with 3,5,9,6,3 -> ${pyr.measured.progress}`);

  // Tempo counts the repetitions inside the time limit, from the camera only.
  const tempo = run('tempo', 'normal', () => undefined);
  const tempoLimit = tempo.spec.arg!.seconds!;
  const slow = run('tempo', 'normal', (d, day) => cameraPush(d, day, tempo.spec.target, { repTimes: Array.from({ length: tempo.spec.target }, (_, i) => (i + 1) * ((tempoLimit * 1000) / tempo.spec.target) * 1.5) }));
  const fast = run('tempo', 'normal', (d, day) => cameraPush(d, day, tempo.spec.target, { repTimes: Array.from({ length: tempo.spec.target }, (_, i) => (i + 1) * ((tempoLimit * 1000) / tempo.spec.target) * 0.9) }));
  const tapped = run('tempo', 'normal', (d, day) => addSet(d, day, 'pushup_std', { reps: tempo.spec.target, source: 'tap', repTimes: Array.from({ length: tempo.spec.target }, (_, i) => i * 100) }));
  check('tempo: too slow does not count fully, in time does, a tapped set never does', slow.measured.progress < slow.spec.target && fast.measured.progress >= fast.spec.target && tapped.measured.progress === 0, `${slow.measured.progress}/${fast.measured.progress}/${tapped.measured.progress} of ${tempo.spec.target}`);

  // Form.
  const lowForm = run('formMaster', 'normal', (d, day) => cameraPush(d, day, 10, { quality: 70 }));
  const goodForm = run('formMaster', 'normal', (d, day) => cameraPush(d, day, 10, { quality: 90 }));
  const shortSet = run('formMaster', 'normal', (d, day) => cameraPush(d, day, 3, { quality: 99 }));
  const handForm = run('formMaster', 'normal', (d, day) => addSet(d, day, 'pushup_std', { reps: 10, source: 'manual', quality: 99 }));
  check('form: needs the camera, enough repetitions and the form value', lowForm.measured.progress < lowForm.spec.target && goodForm.measured.progress >= goodForm.spec.target && shortSet.measured.progress === 0 && handForm.measured.progress === 0);

  // Beat last week uses only the days before.
  const beat = run('beatWeek', 'normal', () => undefined);
  const ref = beat.spec.arg!.reference!;
  check('beat last week: the reference is the best of the same weekday before, the target one more', ref === 28 && beat.spec.target === ref + 1 && beat.spec.arg!.weekday === 2, `${ref} -> ${beat.spec.target}`);
  const easier = run('beatWeek', 'easy', () => undefined);
  const harder = run('beatWeek', 'hard', () => undefined);
  check('beat last week: easy is a bit below, hard clearly above', easier.spec.target < ref && harder.spec.target >= ref + 2);

  // The weak spot.
  const data = rich(D0);
  const env = envOf(data, D0, ctxOf('push'));
  check('weak spot: the group nobody trained is named (legs first)', weakGroupBefore(env) === 'legs', String(weakGroupBefore(env)));
  const legSets = run('weakSpot', 'normal', (d, day) => {
    addSet(d, day, 'squat', { reps: 12, source: 'manual' });
    addSet(d, day, 'crunch', { reps: 12, source: 'manual' });
  });
  check('weak spot: only sets for that group count', legSets.measured.progress === 1 && legSets.spec.arg!.group === 'legs');

  // New exercise.
  const fresh = run('newExercise', 'normal', (d, day) => addSet(d, day, 'lunge', { reps: 8, source: 'manual' }));
  const oldOne = run('newExercise', 'normal', (d, day) => addSet(d, day, 'pushup_std', { reps: 8, source: 'manual' }));
  const stretchOnly = run('newExercise', 'normal', (d, day) => addSet(d, day, 'mob_child', { seconds: 30, source: 'manual' }));
  const stretchEasy = run('newExercise', 'easy', (d, day) => addSet(d, day, 'mob_child', { seconds: 30, source: 'manual' }));
  check('new exercise: counts an exercise never done before, not an old one, a stretch only at the easy level', fresh.measured.progress === 1 && oldOne.measured.progress === 0 && stretchOnly.measured.progress === 0 && stretchEasy.measured.progress === 1);
  const yesterday = run('newExercise', 'normal', (d) => addSet(d, addDays(D0, -1), 'lunge', { reps: 8, source: 'manual' }), D0);
  check('new exercise: one done yesterday is no longer new today', yesterday.measured.progress === 0);

  // Double day.
  const half = run('doubleDay', 'normal', (d, day) => {
    for (let i = 0; i < 3; i++) addSet(d, day, 'pushup_knee', { reps: 8, source: 'manual' });
  });
  check('double day: the two parts count separately', half.measured.progress === 1 && half.measured.parts?.length === 2 && half.measured.parts[0]!.done && !half.measured.parts[1]!.done);

  // Water series and protein meals.
  const sips = run('waterSeries', 'normal', (d, day) => {
    for (const ml of [300, 100, 300, 250, 120, 500, 200, 300]) d.water.push({ ...row(), day, ml });
  });
  check('water series: only drinks of at least 150 ml count', sips.measured.progress === 6, String(sips.measured.progress));
  const meals = run('proteinMeals', 'normal', (d, day) => {
    for (const [meal, protein] of [['breakfast', 20], ['lunch', 10], ['dinner', 30], ['snack', 16]] as const) d.food.push({ ...row(), day, at: 0, foodId: 'x', grams: 100, meal, name: 'x', snapshot: { kcal: 100, protein, carbs: 0, fat: 0 } });
  });
  check('protein meals: counts the meals with enough protein', meals.measured.progress === 3);

  // Early start.
  const early = run('earlyBird', 'easy', (d, day) => d.sets.push({ ...row(), day, at: ts(day, 8, 15), exerciseId: 'pushup_knee', reps: 6, source: 'manual' }), SAT);
  const late = run('earlyBird', 'easy', (d, day) => d.sets.push({ ...row(), day, at: ts(day, 14, 0), exerciseId: 'pushup_knee', reps: 6, source: 'manual' }), SAT);
  check('early start: before 11 counts, the afternoon does not', early.measured.progress === 1 && late.measured.progress === 0);

  // Variety, record, plank.
  const mix = run('varietyDay', 'normal', (d, day) => {
    for (const id of ['pushup_knee', 'pushup_std', 'crunch', 'squat']) addSet(d, day, id, { reps: 8, source: 'manual' });
  });
  check('variety: counts the areas, not the sets', mix.measured.progress === 3, String(mix.measured.progress));
  const rec = run('recordTry', 'hard', (d, day) => cameraPush(d, day, 20));
  check('record: needs more than the best before', rec.spec.target === 21 && rec.measured.progress === 20 && rec.spec.arg!.reference === 20);
  const hold = run('plankHold', 'normal', (d, day) => addSet(d, day, 'plank', { seconds: 20, source: 'manual' }));
  check('plank hold: the longest single plank, not the total', hold.spec.target === 40 && hold.measured.progress === 20, `${hold.spec.target}`);
  const heavyTotal = run('plankTotal', 'normal', (d, day) => {
    addSet(d, day, 'plank', { seconds: 20, source: 'manual' });
    addSet(d, day, 'plank', { seconds: 30, source: 'manual' });
  });
  check('plank total: adds the sets', heavyTotal.measured.progress === 50);
  const km = run('wayKm', 'normal', (d, day) => d.cardio.push({ ...row(), day, startedAt: 1, endedAt: 2, kind: 'bike', distanceM: 4200, movingSeconds: 1000, kcal: 1, source: 'gps' }));
  check('way: counts the distance of the day, typical distance from the runs before', km.spec.target === 3 && km.measured.progress === 4.2, String(km.spec.target));
  const longRun = run('longSession', 'normal', (d, day) => {
    d.cardio.push({ ...row(), day, startedAt: 1, endedAt: 2, kind: 'run', movingSeconds: 600, kcal: 1, source: 'manual' }, { ...row(), day, startedAt: 3, endedAt: 4, kind: 'walk', movingSeconds: 900, kcal: 1, source: 'manual' });
  });
  check('long session: the longest single entry, not the sum', longRun.measured.progress === 15 && longRun.spec.target === 25, `${longRun.spec.target}`);
}

// ---- H. Rewards ----
{
  check('Funken by level rise, the main quest pays more', LEVEL_FUNKEN.easy < LEVEL_FUNKEN.normal && LEVEL_FUNKEN.normal < LEVEL_FUNKEN.hard && questFunken('normal', true) === LEVEL_FUNKEN.normal + MAIN_FUNKEN);
  check('a finished day pays more with every day in a row, up to a limit', dayDoneFunken(1) === DAY_DONE_FUNKEN && dayDoneFunken(2) === DAY_DONE_FUNKEN + 1 && dayDoneFunken(50) === DAY_DONE_FUNKEN + CHAIN_EXTRA_MAX);
  check('the weekly series: three stages, the last one pays most', SERIES.stages.length === 3 && SERIES.funken[2]! > SERIES.funken[1]! && seriesFunken(0) === 0 && seriesFunken(1) === 2 && seriesFunken(3) === 13);

  // Play five days in a row with the real derived values: finish all, then miss a day, then finish only the main quest.
  const data = rich('2026-12-21' as DayKey, { birthYear: 1990 });
  // The history is of the weeks before the switch; what lies after it would already pay quest rewards.
  const keep = (day: DayKey) => day < QUESTS_SINCE || day >= '2026-12-21';
  data.sets = data.sets.filter((s) => keep(s.day));
  data.cardio = data.cardio.filter((s) => keep(s.day));
  const play = (day: DayKey, how: 'all' | 'main' | 'none') => {
    const d = computeDerived(data, [], day);
    const ctx: QuestContext = { max: d.max, dayType: d.todayPlan.type, foodEnabled: true, goals: d.goals };
    for (const q of d.quests) if (how === 'all' || (how === 'main' && q.main)) solve(data, q, day, ctx);
  };
  const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'] as DayKey[];
  const before = computeDerived(data, [], days[0]!);
  check('before anything is done the quests pay nothing', before.questState.funken === 0 && before.questState.today.funken === 0 && before.questState.week.mainDays === 0);
  const funkenBefore = before.funken.earned;
  play(days[0]!, 'all');
  play(days[1]!, 'all');
  play(days[2]!, 'all');
  const three = computeDerived(data, [], days[2]!);
  const boards = days.slice(0, 3).map((day) => computeDerived(data, [], day).quests);
  const base = boards.flat().reduce((s, q) => s + (q.done ? q.funken! : 0), 0);
  const expectedThree = base + dayDoneFunken(1) + dayDoneFunken(2) + dayDoneFunken(3) + seriesFunken(3);
  check('three finished days in a row: all quests done, each on its own', boards.every((b) => b.length >= 4 && b.every((q) => q.done)));
  check('the chain grows to three and each finished day pays more', three.questState.today.chain === 3 && three.questState.today.allDone && three.questState.today.bonus === dayDoneFunken(3));
  check('the Funken of three days are the quests, the day bonuses and the series', three.questState.funken === expectedThree, `${three.questState.funken} = ${expectedThree}`);
  check('the weekly series reached stage three after three main quests', three.questState.week.mainDays === 3 && three.questState.week.reached === 3 && three.questState.week.funken === 13);
  check('the Funken of the quests are part of the balance', three.funken.earned - computeDerived(data, [], days[2]!).funken.milestoneBonus >= three.questState.funken && three.funken.earned > funkenBefore);

  // A missed day costs only the chain.
  play(days[4]!, 'all');
  const afterGap = computeDerived(data, [], days[4]!);
  check('a missed day: the chain starts again, nothing already earned is lost', afterGap.questState.today.chain === 1 && afterGap.questState.funken > three.questState.funken);
  const gapFunken = afterGap.questState.funken - three.questState.funken;
  const board4 = afterGap.quests.reduce((s, q) => s + (q.done ? q.funken! : 0), 0);
  check('and that day pays the quests plus the first bonus again', gapFunken === board4 + dayDoneFunken(1) + (afterGap.questState.week.mainDays >= 4 ? 0 : 0), `${gapFunken} vs ${board4 + dayDoneFunken(1)}`);

  // A day with only the main quest: no day bonus, one more day for the series.
  play(days[5]!, 'main');
  const mainOnly = computeDerived(data, [], days[5]!);
  check('only the main quest: not a finished day, but the series moves on', !mainOnly.questState.today.allDone && mainOnly.quests.filter((q) => q.done).length === 1);
  const weekNext = computeDerived(data, [], addDays(days[2]!, 7));
  check('a new week starts the series from zero, the old one stays paid', weekNext.questState.week.mainDays === 0 && weekNext.questState.week.start === addDays(weekStart(days[2]!), 7) && weekNext.questState.funken >= three.questState.funken);

  // Deleting an entry takes its reward away again.
  const kept = data.sets.length;
  const total = computeDerived(data, [], days[5]!).questState.funken;
  data.sets = data.sets.filter((s) => s.day !== days[0]!);
  data.sessions = data.sessions.filter((s) => s.day !== days[0]!);
  data.cardio = data.cardio.filter((s) => s.day !== days[0]!);
  data.food = data.food.filter((s) => s.day !== days[0]!);
  data.water = data.water.filter((s) => s.day !== days[0]!);
  data.checkins = data.checkins.filter((s) => s.day !== days[0]!);
  data.body = data.body.filter((s) => s.day !== days[0]!);
  check('deleting the entries of a day takes the rewards of that day away', computeDerived(data, [], days[5]!).questState.funken < total && data.sets.length < kept);
}

// ---- I. XP: a finished quest pays the same as before ----
{
  const data = rich('2026-12-21' as DayKey, { birthYear: 1990 });
  const day = '2026-12-21' as DayKey;
  const d0 = computeDerived(data, [], day);
  const ctx: QuestContext = { max: d0.max, dayType: d0.todayPlan.type, foodEnabled: true, goals: d0.goals };
  for (const q of d0.quests.slice(0, 3)) solve(data, q, day, ctx);
  const d1 = computeDerived(data, [], day);
  const doneNow = d1.quests.filter((q) => q.done).length;
  const entries = d1.xp.entries.filter((e) => e.day === day && e.reason === 'quest');
  check('every finished quest pays the usual XP', doneNow >= 3 && entries.length === doneNow && entries.every((e) => e.amount === GAME.xp.quest), `${doneNow} done`);
  check('the quest in the entry is the quest shown (a quest shown as done also pays out)', entries.map((e) => e.refId).sort().join() === d1.quests.filter((q) => q.done).map((q) => q.id).sort().join());
}

// ---- J. Old shapes of data stay valid ----
{
  const empty = person();
  const d = computeDerived(empty, [], D0);
  check('empty data: a board with a main quest, nothing done, nothing paid', d.quests.length >= 4 && d.quests.every((q) => !q.done) && d.questState.funken === 0);
  const old = rich('2026-12-10' as DayKey);
  const dOld = computeDerived(old, [], '2026-12-10' as DayKey);
  check('a day before the switch: three old quests, no extra fields, no quest Funken', dOld.quests.length === 3 && dOld.quests.every((q) => q.area === undefined && q.level === undefined) && dOld.questState.funken === 0);
  const noGoals = boardOf(old, D0, { max: 10, dayType: 'push', foodEnabled: true });
  check('without goals (factor 1, profile values) the board still builds', noGoals.length === 5 && noGoals.every((q) => q.target > 0));
  const kid = rich(D0, { birthYear: 2013, foodEnabled: false });
  const dk = computeDerived(kid, [], D0);
  check('a minor without food: a full board, no food quest, no weighing', dk.quests.length >= 4 && dk.quests.every((q) => q.area !== 'essen' && q.id !== 'weigh'));
  const snapshot = JSON.stringify(old);
  computeDerived(old, [], D0);
  check('building the quests never touches the data', JSON.stringify(old) === snapshot);
  check('nothing quest-like is stored: the data model has no quest field', !JSON.stringify(Object.keys(old)).includes('quest') && !JSON.stringify(Object.keys(old.profile)).toLowerCase().includes('quest'));
}

// ---- K. A year in time ----
{
  const data = rich(D0);
  for (let back = 1; back <= 295; back++) {
    const day = addDays(D0, -70 - back);
    if (weekday(day) % 2 === 0) cameraPush(data, day, 12);
  }
  // A year of daily use after the switch: a camera set, a drink and a meal on every day.
  for (let i = 0; i < 365; i++) {
    const day = addDays(QUESTS_SINCE, i);
    cameraPush(data, day, 12 + (i % 7));
    data.water.push({ ...row(), day, ml: 400 });
    data.food.push({ ...row(), day, at: ts(day, 12), foodId: 'x', grams: 100, meal: 'lunch', name: 'x', snapshot: { kcal: 200, protein: 20, carbs: 10, fat: 5 } });
  }
  const t = Date.now();
  const d = computeDerived(data, [], addDays(QUESTS_SINCE, 364));
  const ms = Date.now() - t;
  check('a year of daily use after the switch: all derived values in reasonable time', ms < 3000 && d.quests.length >= 4 && d.questState.funken > 0, `${ms} ms`);
}

console.log(failed ? `\n${failed} checks failed` : '\nall quest checks passed');
process.exit(failed ? 1 : 0);
