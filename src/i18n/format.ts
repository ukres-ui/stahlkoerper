/** German number, date and duration formatting through Intl. */
import type { DayKey } from '../domain/types';
import { addDays, fromDayKey } from '../domain/dates';

const LOCALE = 'de-DE';

const numberFormats = new Map<number, Intl.NumberFormat>();
export function num(value: number, digits = 0): string {
  let format = numberFormats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: digits });
    numberFormats.set(digits, format);
  }
  return format.format(value);
}

export const fixed = (value: number, digits: number) =>
  new Intl.NumberFormat(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

const plurals = new Intl.PluralRules(LOCALE);
export const plural = (n: number, one: string, many: string) => `${num(n)} ${plurals.select(n) === 'one' ? one : many}`;

const dateShort = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateDayMonth = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const dateLong = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const dateFull = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
const weekdayShort = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' });
const monthShort = new Intl.DateTimeFormat(LOCALE, { month: 'short' });
const monthLong = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
const timeShort = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });

const asDate = (value: DayKey | number) => (typeof value === 'number' ? new Date(value) : fromDayKey(value));

/** TT.MM.JJJJ */
export const date = (value: DayKey | number) => dateShort.format(asDate(value));
export const dayMonth = (value: DayKey | number) => dateDayMonth.format(asDate(value));
export const longDay = (value: DayKey | number) => dateLong.format(asDate(value));
/** 20. Dezember 2026 */
export const fullDate = (value: DayKey | number) => dateFull.format(asDate(value));
export const shortWeekday = (value: DayKey | number) => weekdayShort.format(asDate(value)).replace('.', '');
export const shortMonth = (value: DayKey | number) => monthShort.format(asDate(value)).replace('.', '');
export const month = (value: DayKey | number) => monthLong.format(asDate(value));
export const time = (value: number) => timeShort.format(new Date(value));

export function relativeDay(day: DayKey, today: DayKey): string {
  if (day === today) return 'Heute';
  if (day === addDays(today, -1)) return 'Gestern';
  if (day === addDays(today, 1)) return 'Morgen';
  return longDay(day);
}

export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** 1:05 or 1:02:03 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** "45 s", "12 min", "1 h 5 min" */
export function duration(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`;
}

export const pace = (secPerKm: number | undefined) => (secPerKm && secPerKm < 3600 ? `${clock(secPerKm)} min/km` : '–');
export const paceShort = (secPerKm: number | undefined) => (secPerKm && secPerKm < 3600 ? clock(secPerKm) : '–:––');

export const km = (metres: number, digits = 2) => `${fixed(metres / 1000, digits)} km`;
export const kg = (value: number) => `${num(value, 1)} kg`;
export const kcal = (value: number) => `${num(Math.round(value))} kcal`;
export const grams = (value: number) => `${num(value, value < 10 ? 1 : 0)} g`;

/** Value for an input field with decimal comma. */
export const inputValue = (value: number | undefined) => (value === undefined ? '' : String(value).replace('.', ','));
