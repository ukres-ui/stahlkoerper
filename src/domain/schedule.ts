import type { DayKey, DayPlanType, FocusId, PlanState, Weekday } from './types';
import { addDays, weekNumber, weekStart, weekday } from './dates';
import { isVacation, plannedWeekdays } from './streak';

export const HARD_DAYS: ReadonlySet<DayPlanType> = new Set(['push', 'hiit', 'body']);

const OTHER_ROTATION: DayPlanType[] = ['core', 'body', 'run', 'hiit'];

/** Which weekdays get push-up sessions: as many as possible without two calendar days in a row. */
export function pushWeekdays(trainingDays: readonly Weekday[]): Weekday[] {
  const sorted = [...new Set(trainingDays)].sort((a, b) => a - b) as Weekday[];
  const max = Math.min(3, Math.max(1, Math.ceil(sorted.length / 2)));
  let best: Weekday[] = [];
  const total = 1 << sorted.length;
  let bestScore = -Infinity;
  for (let mask = 1; mask < total; mask++) {
    const pick = sorted.filter((_, i) => mask & (1 << i));
    if (pick.length > max) continue;
    const adjacent = pick.some((d, i) => {
      const next = pick[(i + 1) % pick.length]!;
      return pick.length > 1 && (next - d + 7) % 7 === 1;
    });
    if (adjacent) continue;
    // Prefer more sessions, then evenly spread ones.
    const gaps = pick.map((d, i) => (pick[(i + 1) % pick.length]! - d + 7) % 7 || 7);
    const score = pick.length * 100 + Math.min(...gaps);
    if (score > bestScore) {
      bestScore = score;
      best = pick;
    }
  }
  return best;
}

/** Plan for one calendar week (Monday first) before manual changes. */
export function weekTemplate(trainingDays: readonly Weekday[], weekNo: number): DayPlanType[] {
  const days = [...new Set(trainingDays)].sort((a, b) => a - b) as Weekday[];
  const push = pushWeekdays(days);
  const others = days.filter((d) => !push.includes(d));
  const result: DayPlanType[] = ['rest', 'rest', 'rest', 'rest', 'rest', 'rest', 'rest'];
  for (const d of push) result[d] = 'push';
  // The rotation continues across weeks so every type gets its turn.
  const offset = (((weekNo * Math.max(1, others.length)) % OTHER_ROTATION.length) + OTHER_ROTATION.length) % OTHER_ROTATION.length;
  others.forEach((d, i) => {
    let type = OTHER_ROTATION[(offset + i) % OTHER_ROTATION.length]!;
    // Avoid two hard days in a row where possible.
    const prev = result[(d + 6) % 7];
    if (type === 'hiit' && prev && HARD_DAYS.has(prev)) type = 'run';
    else if (type === 'body' && prev === 'push') type = 'core';
    result[d] = type;
  });
  return result;
}

export interface PlannedDay {
  day: DayKey;
  type: DayPlanType;
  /** Moved or changed by the user. */
  manual: boolean;
  vacation: boolean;
}

export function planFor(plan: PlanState, day: DayKey): PlannedDay {
  const vacation = isVacation(plan, day);
  const override = plan.overrides[day];
  const days = plannedWeekdays(plan.trainingDaysHistory, day);
  const template = weekTemplate(days, weekNumber(day));
  const type = vacation ? 'rest' : (override ?? template[weekday(day)] ?? 'rest');
  return { day, type, manual: !!override && !vacation, vacation };
}

export function planWeek(plan: PlanState, anyDayInWeek: DayKey): PlannedDay[] {
  const monday = weekStart(anyDayInWeek);
  return Array.from({ length: 7 }, (_, i) => planFor(plan, addDays(monday, i)));
}

export type PlanWarning = { day: DayKey; kind: 'hardInRow' | 'pushInRow' | 'noRest' };

export function planWarnings(week: PlannedDay[]): PlanWarning[] {
  const warnings: PlanWarning[] = [];
  for (let i = 1; i < week.length; i++) {
    const a = week[i - 1]!;
    const b = week[i]!;
    if (a.type === 'push' && b.type === 'push') warnings.push({ day: b.day, kind: 'pushInRow' });
    else if (HARD_DAYS.has(a.type) && HARD_DAYS.has(b.type)) warnings.push({ day: b.day, kind: 'hardInRow' });
  }
  if (week.every((d) => d.type !== 'rest' && d.type !== 'mobility')) warnings.push({ day: week[0]!.day, kind: 'noRest' });
  return warnings;
}

/** Overrides that swap the plan of two days. */
export function swapDays(plan: PlanState, a: DayKey, b: DayKey): Record<DayKey, DayPlanType> {
  const typeA = planFor(plan, a).type;
  const typeB = planFor(plan, b).type;
  return { ...plan.overrides, [a]: typeB, [b]: typeA };
}

/** Planned training days since the last activity that passed without any (for the friendly question). */
export function missedPlannedDays(plan: PlanState, activeDays: ReadonlySet<DayKey>, today: DayKey, limit = 14): number {
  let missed = 0;
  for (let i = 1; i <= limit; i++) {
    const day = addDays(today, -i);
    if (day < plan.programStart || activeDays.has(day)) break;
    const type = planFor(plan, day).type;
    if (type !== 'rest' && type !== 'mobility') missed++;
  }
  return missed;
}

/** Combines the plan of this device with one from a backup. Settings of this device win. */
export function mergePlans(own: PlanState, other: PlanState): PlanState {
  const vacations = new Map([...other.vacations, ...own.vacations].map((v) => [`${v.from}/${v.to}`, v]));
  // Training days of this device stay current: newer entries of the backup are left out.
  const latest = own.trainingDaysHistory[own.trainingDaysHistory.length - 1]?.from;
  const older = other.trainingDaysHistory.filter((h) => !latest || h.from < latest);
  const history = new Map([...older, ...own.trainingDaysHistory].map((h) => [h.from, h]));
  const later = other.runWeek > own.runWeek || (other.runWeek === own.runWeek && other.runSessionsDone > own.runSessionsDone);
  return {
    ...own,
    programStart: other.programStart < own.programStart ? other.programStart : own.programStart,
    overrides: { ...other.overrides, ...own.overrides },
    vacations: [...vacations.values()].sort((a, b) => (a.from < b.from ? -1 : 1)),
    trainingDaysHistory: [...history.values()].sort((a, b) => (a.from < b.from ? -1 : 1)),
    runWeek: later ? other.runWeek : own.runWeek,
    runSessionsDone: later ? other.runSessionsDone : own.runSessionsDone,
    updatedAt: Date.now(),
  };
}

export interface FocusDay {
  day: DayKey;
  type: DayPlanType;
  /** The focus training of this day; unset leaves the planned type as it is. */
  focus?: FocusId;
  /** Short extra after the push-ups, not instead of them. */
  extra?: boolean;
}

/** Days whose planned training can give way to a focus. Push-up and endurance days stay. */
const OPEN_DAYS: ReadonlySet<DayPlanType> = new Set(['core', 'body', 'hiit']);

/**
 * The week with the focus laid over it. The plan itself is not changed, so streak and quests stay as they are.
 * What finds no open day is added to a push-up day.
 */
export function focusWeek(week: readonly PlannedDay[], focus: readonly FocusId[]): FocusDay[] {
  const days: FocusDay[] = week.map((d) => ({ day: d.day, type: d.type }));
  if (!focus.length || !week.length) return days;
  const open = days.filter((d) => OPEN_DAYS.has(d.type));
  // Another start every week, so each focus gets its turn.
  const offset = Math.abs(weekNumber(week[0]!.day));
  open.forEach((d, i) => (d.focus = focus[(offset * open.length + i) % focus.length]));
  const missing = focus.filter((f) => !open.some((d) => d.focus === f));
  // A sixpack likes a second day.
  if (focus.includes('sixpack') && open.filter((d) => d.focus === 'sixpack').length + missing.filter((f) => f === 'sixpack').length < 2 && !missing.includes('sixpack')) missing.push('sixpack');
  const push = days.filter((d) => d.type === 'push');
  missing.slice(0, push.length).forEach((f, i) => Object.assign(push[i]!, { focus: f, extra: true }));
  return days;
}
