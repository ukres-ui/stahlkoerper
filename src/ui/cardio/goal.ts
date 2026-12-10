/** The weekly distance goal (only shown, nothing counts differently) and the sums of one week. */
import { signal } from '@preact/signals';
import { appData } from '../../data/store';
import { addDays } from '../../domain/dates';
import { sum } from '../../domain/util';

const KEY = 'sk-week-km';
export const GOAL_MIN = 2;
export const GOAL_MAX = 60;

export const weekGoalKm = signal(Math.min(GOAL_MAX, Math.max(GOAL_MIN, Number(localStorage.getItem(KEY)) || 10)));

export function setWeekGoal(km: number) {
  weekGoalKm.value = Math.min(GOAL_MAX, Math.max(GOAL_MIN, km));
  localStorage.setItem(KEY, String(weekGoalKm.value));
}

export function weekSums(from: string) {
  const to = addDays(from, 6);
  const list = appData.value.cardio.filter((c) => c.day >= from && c.day <= to);
  return {
    km: sum(list.map((c) => (c.distanceM ?? 0) / 1000)),
    minutes: sum(list.map((c) => c.movingSeconds)) / 60,
    list,
  };
}
