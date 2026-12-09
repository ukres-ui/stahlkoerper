import type { DayKey, PlanState, Weekday } from './types';
import { addDays, weekStart, weekday } from './dates';
import { GAME } from './gamification.config';

export interface StreakInput {
  /** Days with training or a rest check-in. */
  activeDays: ReadonlySet<DayKey>;
  /** Days with real training (used to earn shields). */
  trainingDays: ReadonlySet<DayKey>;
  plan: Pick<PlanState, 'trainingDaysHistory' | 'vacations' | 'overrides' | 'programStart'>;
  today: DayKey;
  /** Shields bought on a day (a shield from the shop is added on that day, never retroactively). */
  boughtShields?: ReadonlyMap<DayKey, number>;
  /** Called with the streak at the end of every day (used by the reports). */
  onDay?: (day: DayKey, current: number) => void;
}

export interface StreakResult {
  current: number;
  longest: number;
  shields: number;
  /** Days that were saved by a shield, newest last. */
  shieldedDays: DayKey[];
  /** Today is a planned training day without activity yet. */
  todayOpen: boolean;
}

/** Weekdays that were planned as training days on a given date. */
export function plannedWeekdays(history: PlanState['trainingDaysHistory'], day: DayKey): Weekday[] {
  let days = history[0]?.days ?? [];
  for (const entry of history) {
    if (entry.from <= day) days = entry.days;
  }
  return days;
}

export const isVacation = (plan: Pick<PlanState, 'vacations'>, day: DayKey) =>
  plan.vacations.some((v) => day >= v.from && day <= v.to);

export function isPlannedDay(plan: StreakInput['plan'], day: DayKey): boolean {
  if (isVacation(plan, day)) return false;
  const override = plan.overrides[day];
  if (override) return override !== 'rest' && override !== 'mobility';
  return plannedWeekdays(plan.trainingDaysHistory, day).includes(weekday(day));
}

/**
 * Streak in days. Rest days and vacations neither count nor break it, the current day never breaks it,
 * and a shield saves one missed planned day.
 */
export function computeStreak({ activeDays, trainingDays, plan, today, onDay, boughtShields }: StreakInput): StreakResult {
  const sorted = [...activeDays].filter((d) => d <= today).sort();
  const first = sorted[0];
  if (!first) {
    return { current: 0, longest: 0, shields: 0, shieldedDays: [], todayOpen: isPlannedDay(plan, today) };
  }

  let current = 0;
  let longest = 0;
  let shields = 0;
  let weekTraining = 0;
  let week = weekStart(first);
  let weekAwarded = false;
  const shieldedDays: DayKey[] = [];
  let idle = 0;

  for (let day = first; day <= today; day = addDays(day, 1)) {
    const ws = weekStart(day);
    if (ws !== week) {
      week = ws;
      weekTraining = 0;
      weekAwarded = false;
    }
    if (trainingDays.has(day)) weekTraining++;
    if (!weekAwarded && weekTraining >= GAME.streak.daysForShield) {
      weekAwarded = true;
      // Shields from the shop may lift the stock above the cap, a week of training never takes them away.
      if (shields < GAME.streak.maxShields) shields++;
    }
    const bought = boughtShields?.get(day);
    if (bought) shields += bought;

    if (activeDays.has(day)) {
      current++;
      idle = 0;
      longest = Math.max(longest, current);
    } else if (day < plan.programStart) {
      // Back-dated or imported entries from before the programme only chain when close together.
      if (++idle > 2) current = 0;
    } else if (day !== today && isPlannedDay(plan, day)) {
      if (current > 0 && shields > 0) {
        shields--;
        shieldedDays.push(day);
      } else {
        current = 0;
      }
    }
    onDay?.(day, current);
  }

  return {
    current,
    longest,
    shields,
    shieldedDays,
    todayOpen: !activeDays.has(today) && isPlannedDay(plan, today),
  };
}

/** Number of calendar days in a row with real training, ending yesterday or today. */
export function consecutiveTrainingDays(trainingDays: ReadonlySet<DayKey>, today: DayKey): number {
  let day = trainingDays.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (trainingDays.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}
