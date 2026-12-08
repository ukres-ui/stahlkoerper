/** Calendar export with weekly repeating reminders (chapter 10.2, RFC 5545). */
import type { Weekday } from './types';

export interface IcsEvent {
  weekday: Weekday;
  title: string;
  description: string;
  minutes: number;
}

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;
const pad = (n: number) => String(n).padStart(2, '0');

const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lines longer than 75 octets are folded with a leading space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > (out.length ? 74 : 75)) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join('\r\n ');
}

const local = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

/** `time` is "HH:MM". Events use floating local time, so they follow the phone's time zone. */
export function buildCalendar(events: IcsEvent[], time: string, now: Date, url: string, alarmText: string): string {
  const [h, m] = time.split(':').map(Number);
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stahlkoerper//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const event of events) {
    const start = new Date(now);
    const today = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() + ((event.weekday - today + 7) % 7));
    start.setHours(h ?? 18, m ?? 0, 0, 0);
    const end = new Date(start.getTime() + event.minutes * 60_000);
    lines.push(
      'BEGIN:VEVENT',
      `UID:stahlkoerper-${BYDAY[event.weekday]}@stahlkoerper.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${local(start)}`,
      `DTEND:${local(end)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[event.weekday]}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(`${event.description}\n${url}`)}`,
      `URL:${url}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-PT15M',
      `DESCRIPTION:${escapeText(alarmText)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
