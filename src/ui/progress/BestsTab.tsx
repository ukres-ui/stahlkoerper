/** Personal bests. */
import { derived } from '../../data/store';
import { progress as text } from '../../i18n/de';
import { clock, date, duration, km, num, plural } from '../../i18n/format';
import { href } from '../../app/router';
import { Icon, type IconName } from '../design/icons';
import type { DayKey } from '../../domain/types';

interface Best {
  icon: IconName;
  label: string;
  value: string;
  day?: DayKey;
  link?: string;
}

export function BestsTab() {
  const { stats, streak } = derived.value;
  const bests: Best[] = [
    { icon: 'trophy', label: text.bests.set, value: stats.record ? num(stats.record) : '–', day: stats.recordDay },
    { icon: 'bolt', label: text.bests.day, value: stats.maxDayPushups ? num(stats.maxDayPushups) : '–', day: stats.maxDayPushupsDay },
    { icon: 'target', label: text.bests.plank, value: stats.longestPlankSec ? duration(stats.longestPlankSec) : '–', day: stats.longestPlankDay },
    {
      icon: 'run',
      label: text.bests.run,
      value: stats.longestRunKm ? km(stats.longestRunKm * 1000) : '–',
      link: stats.longestRunId ? href('ausdauer', { id: stats.longestRunId }) : undefined,
    },
    {
      icon: 'timer',
      label: text.bests.km,
      value: stats.fastestKmSec ? clock(stats.fastestKmSec) : '–',
      link: stats.fastestKmId ? href('ausdauer', { id: stats.fastestKmId }) : undefined,
    },
    { icon: 'flame', label: text.bests.streak, value: streak.longest ? plural(streak.longest, 'Tag', 'Tage') : '–' },
  ];
  return (
    <div class="grid-2 enter">
      {bests.map((b) => {
        const content = (
          <>
            <Icon name={b.icon} size={30} class="accent" />
            <b class="best-value num">{b.value}</b>
            <span class="small">{b.label}</span>
            {b.day && <span class="tiny muted">{date(b.day)}</span>}
          </>
        );
        return b.link ? (
          <a key={b.label} class="panel best" href={b.link}>
            {content}
          </a>
        ) : (
          <div key={b.label} class="panel best">
            {content}
          </div>
        );
      })}
    </div>
  );
}
