/** The signature of the alarm: a sky whose sun stands as high as the morning has come, and a row of won mornings. */
import type { ComponentChildren } from 'preact';
import { addDays } from '../../domain/dates';
import type { Morning } from '../../domain/alarm';
import type { DayKey } from '../../domain/types';
import { alarmText as text } from '../../i18n/alarm.de';

/** `rise`: 0 = night, 1 = bright day. */
export function Sky({ rise, children }: { rise: number; children?: ComponentChildren }) {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return (
    <div class="al-sky" style={{ '--rise': clamp(rise) }} aria-hidden="true">
      <i class="al-sky-stars" style={{ opacity: clamp(1 - rise * 2.2) }} />
      <i class="al-sky-dawn" style={{ opacity: clamp(rise * 2.2) }} />
      <i class="al-sky-day" style={{ opacity: clamp((rise - 0.55) * 2.4) }} />
      <div class="al-sun">
        <i />
      </div>
      {children}
      <svg class="al-hills" viewBox="0 0 400 200" preserveAspectRatio="none">
        <path class="far" d="M0 92 L62 48 L112 82 L196 18 L262 76 L318 50 L400 96 V200 H0 Z" />
        <path class="near" d="M0 132 L84 94 L150 134 L246 90 L312 132 L400 106 V200 H0 Z" />
      </svg>
    </div>
  );
}

/** The last seven days: a full sun for every morning that was won. */
export function Suns({ log, today }: { log: readonly Morning[]; today: DayKey }) {
  const won = new Set(log.filter((m) => m.ok).map((m) => m.day));
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <div class="al-suns" role="img" aria-label={`${text.suns}: ${days.filter((d) => won.has(d)).length}`}>
      {days.map((day, i) => (
        <i key={day} class={won.has(day) ? 'on' : undefined} style={{ animationDelay: `${i * 60}ms` }} />
      ))}
    </div>
  );
}
