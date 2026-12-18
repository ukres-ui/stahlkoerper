/** Personal bests: strength in orange, endurance in blue, the number itself stays white. */
import { derived } from '../../data/store';
import { progress as text } from '../../i18n/de';
import { clock, date, duration, km, num } from '../../i18n/format';
import { href } from '../../app/router';
import { Icon, type IconName } from '../design/icons';
import type { DayKey } from '../../domain/types';

interface Best {
  area: 'kraft' | 'ausdauer';
  icon: IconName;
  label: string;
  value: string;
  day?: DayKey;
  link?: string;
}

export function BestsTab() {
  const { stats, streak } = derived.value;
  const bests: Best[] = [
    { area: 'kraft', icon: 'trophy', label: text.bests.set, value: stats.record ? num(stats.record) : '–', day: stats.recordDay },
    { area: 'kraft', icon: 'bolt', label: text.bests.day, value: stats.maxDayPushups ? num(stats.maxDayPushups) : '–', day: stats.maxDayPushupsDay },
    { area: 'kraft', icon: 'target', label: text.bests.plank, value: stats.longestPlankSec ? duration(stats.longestPlankSec) : '–', day: stats.longestPlankDay },
    {
      area: 'ausdauer',
      icon: 'run',
      label: text.bests.run,
      value: stats.longestRunKm ? km(stats.longestRunKm * 1000) : '–',
      link: stats.longestRunId ? href('ausdauer', { id: stats.longestRunId }) : undefined,
    },
    {
      area: 'ausdauer',
      icon: 'timer',
      label: text.bests.km,
      value: stats.fastestKmSec ? clock(stats.fastestKmSec) : '–',
      link: stats.fastestKmId ? href('ausdauer', { id: stats.fastestKmId }) : undefined,
    },
    { area: 'kraft', icon: 'flame', label: text.bests.streak, value: streak.longest ? text.dayCount(streak.longest) : '–' },
  ];
  return (
    <div class="grid-2 enter">
      {bests.map((b) => {
        const content = (
          <>
            <span class="pg-ico big">
              <Icon name={b.icon} size={22} />
            </span>
            <b class="best-value num">{b.value}</b>
            <span class="best-label">{b.label}</span>
            {b.day && <span class="best-day">{date(b.day)}</span>}
          </>
        );
        return b.link ? (
          <a key={b.label} class={`panel best ar-${b.area}`} href={b.link}>
            {content}
          </a>
        ) : (
          <div key={b.label} class={`panel best ar-${b.area}`}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
