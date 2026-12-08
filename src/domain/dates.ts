import type { DayKey, Weekday } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of a timestamp. */
export function toDayKey(date: Date | number): DayKey {
  const d = typeof date === 'number' ? new Date(date) : date;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parts(key: DayKey): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

/** Date object at local noon, safe against daylight saving shifts. */
export function fromDayKey(key: DayKey): Date {
  const [y, m, d] = parts(key);
  return new Date(y, m - 1, d, 12);
}

/** Calendar arithmetic in UTC so daylight saving never adds or drops a day. */
const utc = (key: DayKey) => {
  const [y, m, d] = parts(key);
  return Date.UTC(y, m - 1, d);
};

export function addDays(key: DayKey, n: number): DayKey {
  const d = new Date(utc(key) + n * 86_400_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Days from a to b (positive when b is later). */
export function diffDays(a: DayKey, b: DayKey): number {
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

export function weekday(key: DayKey): Weekday {
  return ((new Date(utc(key)).getUTCDay() + 6) % 7) as Weekday;
}

export function weekStart(key: DayKey): DayKey {
  return addDays(key, -weekday(key));
}

export function monthKey(key: DayKey): string {
  return key.slice(0, 7);
}

/** All days from `from` to `to`, inclusive. */
export function dayRange(from: DayKey, to: DayKey): DayKey[] {
  const out: DayKey[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function lastDays(today: DayKey, count: number): DayKey[] {
  return dayRange(addDays(today, -(count - 1)), today);
}

/** Running number of the calendar week since 1970, used for rotating plans. */
export function weekNumber(key: DayKey): number {
  return Math.floor(diffDays('1970-01-05', weekStart(key)) / 7);
}
