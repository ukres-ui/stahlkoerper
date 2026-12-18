/**
 * Everything the screens show is rebuilt from the raw entries here (rebuildDerived, chapter 4.3).
 */
import type { AppData, DayKey } from './types';
import { computeStats, countedReps, type Stats } from './stats';
import { computeStreak, consecutiveTrainingDays, type StreakResult } from './streak';
import { computeXp, type XpResult } from './xp';
import { levelProgress, type LevelProgress } from './level';
import { BADGES, isUnlocked, type MetricValues } from './badges';
import { planFor, planWeek, missedPlannedDays, type PlannedDay } from './schedule';
import {
  currentMax,
  nextSession,
  pushHistory,
  testResults,
  type PlanProfile,
  type PushHistoryItem,
  type PushPlan,
  type TestResult,
} from './plan';
import { dailyQuests, firstRunDay, indexByDay, weeklyChallenge, type Challenge, type Quest } from './quests';
import { computeQuestState, type QuestState } from './quest-state';
import { forecast, type Forecast } from './forecast';
import { coreLevelFor } from './workouts';
import { addDays, toDayKey, weekStart } from './dates';
import { RECORD_PUSHUPS } from './exercises';
import { GAME } from './gamification.config';
import { bestBefore, goalDays, goalTimeline, type DayGoals } from './goals';
import { boughtShieldsByDay, computeFunken, computeWeekStreak, type Funken, type WeekStreak } from './shop';

export interface StoredBadge {
  badgeId: string;
  at: number;
}

export interface Derived {
  today: DayKey;
  stats: Stats;
  streak: StreakResult;
  /** Funken (the in-app currency) earned, spent and left, computed from the history. */
  funken: Funken;
  /** Weeks in a row with enough training. */
  weekStreak: WeekStreak;
  /** Today's goals for energy, protein, water and extra push-ups, with the reasons. */
  goals: DayGoals;
  goalsOn: (day: DayKey) => DayGoals;
  metrics: MetricValues;
  /** All badges that are currently fulfilled. */
  fulfilled: Set<string>;
  /** Unlock time of badges that are stored and still fulfilled. */
  badgeTimes: Map<string, number>;
  xp: XpResult;
  level: LevelProgress;
  history: PushHistoryItem[];
  tests: TestResult[];
  max: number;
  planProfile: PlanProfile;
  push: PushPlan;
  todayPlan: PlannedDay;
  week: PlannedDay[];
  quests: Quest[];
  /** What the quests added up to: Funken paid, the chain of finished days, the weekly series. */
  questState: QuestState;
  challenge: Challenge;
  forecast: Forecast;
  coreLevel: 1 | 2 | 3;
  trainedToday: boolean;
  missed: number;
  needsRest: boolean;
  nextMilestone?: number;
}

export function computeDerived(data: AppData, stored: StoredBadge[], today: DayKey): Derived {
  const stats = computeStats(data);
  const streakByDay = new Map<DayKey, number>();
  const shopLog = data.profile.shop?.log ?? [];
  const streak = computeStreak({
    activeDays: stats.activeDays,
    trainingDays: stats.trainingDays,
    plan: data.plan,
    today,
    boughtShields: boughtShieldsByDay(shopLog),
    onDay: (day, current) => streakByDay.set(day, current),
  });

  // Goals of every week, replayed from the history. Badges count the days on which the goal of that day was reached.
  const index = indexByDay(data);
  const goals = goalTimeline({ data, index, today, implausible: stats.implausibleSets, trainingDays: stats.trainingDays, maxOn: bestBefore(data, stats.implausibleSets) });
  const reached = goalDays(index, goals, stats.implausibleSets);
  stats.proteinGoalDays = reached.protein;
  stats.waterGoalDays = reached.water;

  const metrics: MetricValues = {
    record: stats.record,
    dayPushups: stats.maxDayPushups,
    totalPushups: stats.totalPushups,
    longestStreak: streak.longest,
    workouts: stats.workouts,
    coreWorkouts: stats.coreWorkouts,
    plankSec: stats.longestPlankSec,
    cardioKm: stats.cardioKm,
    longestRunKm: stats.longestRunKm,
    cardioMinutes: stats.cardioMinutes,
    foodDays: stats.foodDays,
    proteinDays: stats.proteinGoalDays,
    waterDays: stats.waterGoalDays,
    weeks3: stats.weeksWithThree,
    qualitySets: stats.qualitySets,
    cameraReps: stats.cameraValidReps,
    variants: stats.variants,
    earlySessions: stats.earlySessions,
    restCheckins: stats.restCheckins,
    usedScanner: data.flags.usedScanner ? 1 : 0,
    usedGps: data.flags.usedGps ? 1 : 0,
    usedBackup: data.flags.usedBackup ? 1 : 0,
  };
  const fulfilled = new Set(BADGES.filter((b) => isUnlocked(b, metrics)).map((b) => b.id));
  const badgeTimes = new Map<string, number>();
  for (const s of stored) if (fulfilled.has(s.badgeId)) badgeTimes.set(s.badgeId, s.at);

  // Typos must not size the training plan.
  const plausible = data.sets.filter((s) => !stats.implausibleSets.has(s.id));
  const history = pushHistory(data.sessions, plausible);
  const tests = testResults(history, plausible);

  // Best set before a given day, found by binary search in a running maximum.
  const steps: { day: DayKey; best: number }[] = [];
  let running = data.profile.startMaxPushups;
  for (const s of [...plausible].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))) {
    if (!RECORD_PUSHUPS.has(s.exerciseId) || countedReps(s) <= running) continue;
    running = countedReps(s);
    steps.push({ day: s.day, best: running });
  }
  const maxOn = (day: DayKey) => {
    let lo = 0;
    let hi = steps.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (steps[mid]!.day < day) lo = mid + 1;
      else hi = mid;
    }
    return lo > 0 ? steps[lo - 1]!.best : data.profile.startMaxPushups;
  };

  // The Funken the quests pay on top of their XP (difficulty, main quest, finished days, weekly series), see domain/quest-rewards.ts.
  const questState = computeQuestState({
    data,
    index,
    today,
    implausible: stats.implausibleSets,
    ctxOn: (day) => ({ max: maxOn(day), dayType: planFor(data.plan, day).type, foodEnabled: data.profile.foodEnabled, goals: goals.on(day) }),
  });

  const xp = computeXp({
    data,
    badges: [...badgeTimes].map(([badgeId, at]) => ({ badgeId, day: toDayKey(at) })),
    today,
    dayType: (day) => planFor(data.plan, day).type,
    maxOn,
    goalsOn: goals.on,
  });

  const planProfile: PlanProfile = {
    startMax: data.profile.startMaxPushups,
    record: stats.record,
    manualPhase: data.profile.manualPhase,
    wristPain: data.profile.wristPain,
    equipment: data.profile.equipment,
  };
  const max = currentMax(tests, plausible, planProfile, today);
  const push = nextSession({ history, tests, max }, planProfile, today);
  const todayPlan = planFor(data.plan, today);

  const testPoints = tests.map((t) => ({ day: t.day, max: t.reps }));
  const forecastResult = forecast(testPoints, today);

  return {
    today,
    stats,
    streak,
    funken: computeFunken(xp.byDay, streakByDay, streak.current, streak.longest, shopLog, (data.bonusFunken ?? 0) + questState.funken),
    weekStreak: computeWeekStreak(stats.trainingDays, data.plan, today),
    goals: goals.today,
    goalsOn: goals.on,
    metrics,
    fulfilled,
    badgeTimes,
    xp,
    level: levelProgress(xp.total),
    history,
    tests,
    max,
    planProfile,
    push,
    todayPlan,
    week: planWeek(data.plan, today),
    // The same maximum as in computeXp, so a quest shown as done also pays out.
    quests: dailyQuests(data, index, today, { max: maxOn(today), dayType: todayPlan.type, foodEnabled: data.profile.foodEnabled, goals: goals.today }, stats.implausibleSets),
    questState,
    challenge: weeklyChallenge(data, index, today, maxOn(weekStart(today)), stats.implausibleSets, firstRunDay(data)),
    forecast: forecastResult,
    coreLevel: data.profile.coreLevel ?? coreLevelFor(stats.longestPlankSec),
    trainedToday: stats.trainingDays.has(today),
    missed: missedPlannedDays(data.plan, stats.activeDays, today),
    needsRest: consecutiveTrainingDays(stats.trainingDays, today) >= GAME.regenerationAfterDays,
    nextMilestone: GAME.milestones.find((m) => m > stats.record),
  };
}

export interface WeekReport {
  from: DayKey;
  to: DayKey;
  pushups: number;
  previousPushups: number;
  trainingDays: number;
  minutes: number;
  km: number;
  newRecord?: number;
  xp: number;
  tip: 'moreDays' | 'rest' | 'endurance' | 'protein' | 'keepGoing' | 'test';
}

/** Report about the week before the current one. Undefined when nothing happened. */
export function weekReport(data: AppData, derived: Derived): WeekReport | undefined {
  const from = addDays(weekStart(derived.today), -7);
  const to = addDays(from, 6);
  const inRange = (d: DayKey, a = from, b = to) => d >= a && d <= b;
  const days = [...derived.stats.trainingDays].filter((d) => inRange(d));
  if (!days.length) return undefined;
  let pushups = 0;
  let previousPushups = 0;
  for (const [day, reps] of derived.stats.pushByDay) {
    if (inRange(day)) pushups += reps;
    else if (inRange(day, addDays(from, -7), addDays(from, -1))) previousPushups += reps;
  }
  let seconds = 0;
  let km = 0;
  for (const w of data.sessions) if (inRange(w.day)) seconds += w.activeSeconds;
  for (const c of data.cardio) {
    if (!inRange(c.day)) continue;
    seconds += c.movingSeconds;
    km += (c.distanceM ?? 0) / 1000;
  }
  let xp = 0;
  for (const [day, amount] of derived.xp.byDay) if (inRange(day)) xp += amount;
  const recordDays = derived.stats.recordDay && inRange(derived.stats.recordDay) ? derived.stats.record : undefined;
  const lastTest = derived.tests[derived.tests.length - 1];
  const tip: WeekReport['tip'] =
    days.length >= 6
      ? 'rest'
      : days.length < 3
        ? 'moreDays'
        : km === 0
          ? 'endurance'
          : !lastTest || lastTest.day < addDays(from, -7)
            ? 'test'
            : data.profile.foodEnabled && derived.stats.proteinGoalDays === 0
              ? 'protein'
              : 'keepGoing';
  return { from, to, pushups, previousPushups, trainingDays: days.length, minutes: Math.round(seconds / 60), km, newRecord: recordDays, xp, tip };
}
