/* Simulation of the alarm clock's time logic, including midnight, daylight saving and clock jumps. */
import {
  addMorning,
  alarmCalendar,
  checkAlarms,
  fixSnooze,
  mathTask,
  morningStreak,
  nextAlarm,
  nextRing,
  spendOnce,
  startWatch,
  SNOOZE_MS,
  type Alarm,
  type Morning,
  type Watch,
} from '../src/domain/alarm';
import type { Weekday } from '../src/domain/types';

// A fixed zone with daylight saving, so the run is the same everywhere.
process.env.TZ = 'Europe/Berlin';

let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` (${detail})`}`);
}

const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime();
const show = (t?: number) => (t === undefined ? 'none' : new Date(t).toString().slice(0, 24));
const alarm = (time: string, days: Weekday[], since: number, id = 'a'): Alarm => ({ id, time, days, enabled: true, challenge: 'pushups', reps: 10, snoozes: 1, since });

/** Looks at the clock every `step` from start to end and collects what rang. */
function run(list: Alarm[], start: number, end: number, step = 1000, watch: Watch = startWatch(start)) {
  const rang: number[] = [];
  const missed: number[] = [];
  for (let now = start; now <= end; now += step) {
    const r = checkAlarms(list, watch, now);
    watch = r.watch;
    if (r.ring) rang.push(r.ring.at);
    missed.push(...r.missed.map((m) => m.at));
  }
  return { rang, missed, watch };
}

check('time zone applies', new Date(at(2027, 1, 1)).getTimezoneOffset() === -60 && new Date(at(2027, 7, 1)).getTimezoneOffset() === -120);

// 2026-12-10 is a Thursday.
const thu = at(2026, 12, 10, 21, 0);
const daily = alarm('06:45', [], thu);
check('one-off rings the next morning', nextRing(daily, thu) === at(2026, 12, 11, 6, 45), show(nextRing(daily, thu)));
check('one-off is over afterwards', nextRing(daily, at(2026, 12, 11, 6, 45)) === undefined);

const school = alarm('06:45', [0, 1, 2, 3, 4], thu);
check('school alarm skips the weekend', nextRing(school, at(2026, 12, 11, 7, 0)) === at(2026, 12, 14, 6, 45), show(nextRing(school, at(2026, 12, 11, 7, 0))));

const justPast = alarm('06:00', [0, 1, 2, 3, 4, 5, 6], at(2026, 12, 10, 6, 0, 30));
const r0 = run([justPast], justPast.since, justPast.since + 60_000);
check('saving just after the time does not ring at once', r0.rang.length === 0 && r0.missed.length === 0);

const midnight = alarm('00:00', [4], at(2026, 12, 10, 23, 0));
const r1 = run([midnight], at(2026, 12, 10, 23, 55), at(2026, 12, 11, 0, 5));
check('midnight on Friday rings once', r1.rang.length === 1 && r1.rang[0] === at(2026, 12, 11, 0, 0), r1.rang.map(show).join(', '));
const late = alarm('23:59', [6], thu);
const r2 = run([late], at(2026, 12, 13, 23, 50), at(2026, 12, 14, 0, 10));
check('Sunday 23:59 rings once over the week change', r2.rang.length === 1);

// Spring forward: 2027-03-28, 02:00 becomes 03:00.
const gap = alarm('02:30', [0, 1, 2, 3, 4, 5, 6], at(2027, 3, 27, 12, 0));
const r3 = run([gap], at(2027, 3, 28, 0, 0), at(2027, 3, 29, 5, 0), 20_000);
check('a skipped 02:30 still rings once, then normally', r3.rang.length === 2 && new Date(r3.rang[0]!).getHours() === 3 && r3.rang[1] === at(2027, 3, 29, 2, 30), r3.rang.map(show).join(', '));
const sunday = alarm('07:00', [6], at(2027, 3, 27, 12, 0));
check('spring forward: 07:00 stays 07:00', new Date(nextRing(sunday, sunday.since)!).getHours() === 7);
check('spring forward: that night is one hour shorter', nextRing(sunday, at(2027, 3, 27, 23, 0))! - at(2027, 3, 27, 23, 0) === 7 * 3_600_000);

// Fall back: 2027-10-31, 03:00 becomes 02:00, so 02:30 exists twice.
const twice = alarm('02:30', [0, 1, 2, 3, 4, 5, 6], at(2027, 10, 30, 12, 0));
const r4 = run([twice], at(2027, 10, 31, 0, 0), at(2027, 10, 31, 5, 0), 20_000);
check('a doubled 02:30 rings only once', r4.rang.length === 1, r4.rang.map(show).join(', '));

// The page slept (app in the background).
const wake = alarm('06:45', [], thu);
const slept = checkAlarms([wake], startWatch(thu), at(2026, 12, 11, 6, 55));
check('back 10 minutes late: it still rings', slept.ring?.at === at(2026, 12, 11, 6, 45));
const slept2 = checkAlarms([wake], startWatch(thu), at(2026, 12, 11, 9, 0));
check('back two hours late: missed, no ringing', !slept2.ring && slept2.missed.length === 1);
const slept3 = checkAlarms([school], startWatch(thu), at(2026, 12, 17, 12, 0));
check('a week asleep reports the latest miss only', slept3.missed.length === 1 && slept3.missed[0]!.at === at(2026, 12, 17, 6, 45));

// Clock jumps.
const jump = alarm('06:45', [0, 1, 2, 3, 4, 5, 6], thu);
const before = checkAlarms([jump], startWatch(thu), at(2026, 12, 11, 6, 45, 1));
const back = run([jump], at(2026, 12, 11, 6, 40), at(2026, 12, 11, 6, 50), 1000, before.watch);
check('clock set back does not ring twice', !!before.ring && back.rang.length === 0);
const far = run([jump], at(2026, 12, 11, 5, 0), at(2026, 12, 12, 6, 50), 30_000, before.watch);
check('and the next day rings again', far.rang.length === 1 && far.rang[0] === at(2026, 12, 12, 6, 45), far.rang.map(show).join(', '));
const forward = checkAlarms([jump], startWatch(at(2026, 12, 11, 6, 0)), at(2026, 12, 11, 7, 0));
check('clock jumping over the time rings', forward.ring?.at === at(2026, 12, 11, 6, 45));
check('snooze survives a clock set back', fixSnooze(10 * 3_600_000, 8 * 3_600_000) === 8 * 3_600_000 + SNOOZE_MS);
check('a normal snooze stays', fixSnooze(SNOOZE_MS + 1000, 1000) === SNOOZE_MS + 1000);

const two = [alarm('06:45', [], thu, 'x'), alarm('06:30', [], thu, 'y')];
check('next of several', nextAlarm(two, thu)?.alarm.id === 'y');
const spent = spendOnce(two, ['y']);
check('one-off switches off after ringing', spent[1]!.enabled === false && spent[0]!.enabled);

let log: Morning[] = [];
for (const day of ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08']) log = addMorning(log, day, true);
check('streak runs over the weekend', morningStreak(log, '2026-12-08') === 4);
check('streak holds the day after', morningStreak(log, '2026-12-09') === 4);
check('a missed morning ends it', morningStreak(addMorning(log, '2026-12-09', false), '2026-12-09') === 0);
check('a won morning cannot be lost later', morningStreak(addMorning(log, '2026-12-08', false), '2026-12-08') === 4);
check('long pause ends it', morningStreak(log, '2026-12-20') === 0);

let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
let sane = true;
for (let i = 0; i < 500; i++) {
  const t = mathTask(random);
  const [a, op, b] = t.question.split(' ');
  const real = op === '+' ? Number(a) + Number(b) : op === '×' ? Number(a) * Number(b) : Number(a) - Number(b);
  if (real !== t.answer || t.answer <= 0) sane = false;
}
check('500 sums are right and positive', sane);

const ics = alarmCalendar([school, { ...daily, id: 'off', enabled: false }], thu, 'Wecker', 'Aufstehen, jetzt; wirklich');
check('calendar has one repeating event', (ics.match(/BEGIN:VEVENT/g) ?? []).length === 1 && ics.includes('BYDAY=MO,TU,WE,TH,FR'));
check('calendar reminds at the time', ics.includes('TRIGGER:PT0S') && ics.includes('DTSTART:20261211T064500'));
check('calendar escapes and ends right', ics.includes('Aufstehen\\, jetzt\\; wirklich') && ics.endsWith('END:VCALENDAR\r\n'));

console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
