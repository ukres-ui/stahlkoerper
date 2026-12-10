/**
 * Time logic of the alarm clock. Pure: every function gets the current time, nothing reads the clock itself.
 * All times are local wall-clock times; the platform's Date handles daylight saving.
 */
import { addDays, diffDays, toDayKey, weekday } from './dates';
import type { DayKey, Weekday } from './types';

export type Challenge = 'pushups' | 'squats' | 'math';

export interface Alarm {
  id: string;
  /** "HH:MM" */
  time: string;
  /** Empty: rings once. */
  days: Weekday[];
  enabled: boolean;
  challenge: Challenge;
  /** Repetitions, or number of arithmetic tasks. */
  reps: number;
  /** How often it may be snoozed per morning. */
  snoozes: number;
  /** Saved or switched on at this time; nothing before it counts. */
  since: number;
}

export const MIN_REPS = 3;
export const MAX_REPS = 30;
export const SNOOZE_MS = 5 * 60_000;
/** Noticed this late it still rings, later it counts as missed. */
export const LATE_RING_MS = 30 * 60_000;
/** Ringing without any progress stops after this, so it does not run all day. */
export const RING_LIMIT_MS = 15 * 60_000;
/** Mornings this far apart still belong to one streak, so a weekend does not break it. */
const STREAK_GAP_DAYS = 3;

/** The moment the wall clock shows `time` on that day. A time skipped by daylight saving moves forward. */
export function wallTime(day: DayKey, time: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y!, m! - 1, d, h, min, 0, 0).getTime();
}

const rings = (days: readonly Weekday[], day: DayKey) => !days.length || days.includes(weekday(day));

function firstAfter(time: string, days: readonly Weekday[], after: number): number {
  const base = toDayKey(after);
  for (let offset = -1; offset <= 8; offset++) {
    const day = addDays(base, offset);
    if (!rings(days, day)) continue;
    const at = wallTime(day, time);
    if (at > after) return at;
  }
  throw new Error('no occurrence');
}

function lastUntil(time: string, days: readonly Weekday[], now: number): number | undefined {
  const base = toDayKey(now);
  for (let offset = 1; offset >= -8; offset--) {
    const day = addDays(base, offset);
    if (!rings(days, day)) continue;
    const at = wallTime(day, time);
    if (at <= now) return at;
  }
  return undefined;
}

/** When this alarm rings next; undefined when it is off or a one-time alarm is over. */
export function nextRing(alarm: Alarm, now: number): number | undefined {
  if (!alarm.enabled) return undefined;
  if (alarm.days.length) return firstAfter(alarm.time, alarm.days, Math.max(now, alarm.since));
  const at = firstAfter(alarm.time, [], alarm.since);
  return at > now ? at : undefined;
}

/** The latest time this alarm should have rung up to `now`. */
export function lastDue(alarm: Alarm, now: number): number | undefined {
  if (!alarm.enabled) return undefined;
  const at = alarm.days.length ? lastUntil(alarm.time, alarm.days, now) : firstAfter(alarm.time, [], alarm.since);
  return at !== undefined && at > alarm.since && at <= now ? at : undefined;
}

export function nextAlarm(alarms: readonly Alarm[], now: number): { alarm: Alarm; at: number } | undefined {
  let best: { alarm: Alarm; at: number } | undefined;
  for (const alarm of alarms) {
    const at = nextRing(alarm, now);
    if (at !== undefined && (!best || at < best.at)) best = { alarm, at };
  }
  return best;
}

export interface Watch {
  /** Time of the last look at the clock. */
  cursor: number;
  /** Per alarm the occurrence that was already handled. */
  rung: Record<string, number>;
}

export interface Due {
  alarm: Alarm;
  at: number;
}

export const startWatch = (now: number): Watch => ({ cursor: now, rung: {} });

/**
 * Compares two looks at the clock, so nothing is lost when the page slept or the clock jumped forward,
 * and nothing rings twice when it jumped back.
 */
export function checkAlarms(alarms: readonly Alarm[], watch: Watch, now: number): { watch: Watch; ring?: Due; missed: Due[] } {
  const from = Math.min(watch.cursor, now);
  const rung = { ...watch.rung };
  const due: Due[] = [];
  for (const alarm of alarms) {
    const at = lastDue(alarm, now);
    if (at === undefined || at <= from || at <= (rung[alarm.id] ?? 0)) continue;
    rung[alarm.id] = at;
    due.push({ alarm, at });
  }
  due.sort((a, b) => b.at - a.at);
  const ring = due.find((d) => now - d.at <= LATE_RING_MS);
  // Several at once: the latest one rings and covers the others of the same half hour.
  const missed = due.filter((d) => now - d.at > LATE_RING_MS);
  return { watch: { cursor: now, rung }, ring, missed };
}

/** A clock set back must not stretch the pause. */
export const fixSnooze = (until: number, now: number) => (until - now > SNOOZE_MS + 60_000 ? now + SNOOZE_MS : until);

/** A one-time alarm switches itself off once it was due. */
export const spendOnce = (alarms: readonly Alarm[], ids: readonly string[]): Alarm[] =>
  alarms.map((a) => (!a.days.length && ids.includes(a.id) ? { ...a, enabled: false } : a));

export interface Morning {
  day: DayKey;
  ok: boolean;
}

/** One entry per day; a morning once won stays won (a second alarm cannot take it away). */
export function addMorning(log: readonly Morning[], day: DayKey, ok: boolean): Morning[] {
  const old = log.find((m) => m.day === day);
  const rest = log.filter((m) => m.day !== day);
  return [...rest, { day, ok: ok || !!old?.ok }].sort((a, b) => a.day.localeCompare(b.day));
}

export function morningStreak(log: readonly Morning[], today: DayKey): number {
  let streak = 0;
  let later = today;
  for (let i = log.length - 1; i >= 0; i--) {
    const m = log[i]!;
    if (!m.ok || diffDays(m.day, later) > STREAK_GAP_DAYS) break;
    streak++;
    later = m.day;
  }
  return streak;
}

export interface Task {
  question: string;
  answer: number;
}

/** Arithmetic that needs an awake head but no paper. */
export function mathTask(random: () => number): Task {
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const kind = int(0, 2);
  if (kind === 0) {
    const a = int(27, 89);
    const b = int(14, 79);
    return { question: `${a} + ${b}`, answer: a + b };
  }
  if (kind === 1) {
    const a = int(61, 99);
    const b = int(13, 49);
    return { question: `${a} − ${b}`, answer: a - b };
  }
  const a = int(6, 13);
  const b = int(4, 9);
  return { question: `${a} × ${b}`, answer: a * b };
}

const pad = (n: number) => String(n).padStart(2, '0');
const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;
const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Floating local time, so the calendar follows the phone's time zone. */
const floating = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
};

/** RFC 5545 lines are at most 75 octets; longer ones continue after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let out = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 74) {
      out += '\r\n ';
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

/** Backup in the phone's calendar: one event per active alarm that reminds exactly at the alarm time. */
export function alarmCalendar(alarms: readonly Alarm[], now: number, title: string, description: string): string {
  const stamp = new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stahlkoerper//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const alarm of alarms) {
    const start = nextRing(alarm, now);
    if (start === undefined) continue;
    lines.push('BEGIN:VEVENT', `UID:wecker-${alarm.id}@stahlkoerper.app`, `DTSTAMP:${stamp}`, `DTSTART:${floating(start)}`, 'DURATION:PT5M');
    if (alarm.days.length) lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${alarm.days.map((d) => BYDAY[d]).join(',')}`);
    lines.push(
      `SUMMARY:${escapeText(title)}`,
      `DESCRIPTION:${escapeText(description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:PT0S',
      `DESCRIPTION:${escapeText(title)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
