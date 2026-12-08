/** Summary of the previous week with a share picture. */
import type { WeekReport } from '../../domain/derived';
import { derived } from '../../data/store';
import { progress, report as text } from '../../i18n/de';
import { dayMonth, fixed, num } from '../../i18n/format';
import { Button, CountUp, Stat } from './base';
import { Sheet } from './overlay';
import { shareWeekCard } from '../share/card';

const label = (key: string) => text[key] as string;
const format = <T,>(key: string, value: T) => (text[key] as (v: T) => string)(value);

export function WeekReportSheet({ week, onClose }: { week: WeekReport; onClose: () => void }) {
  return (
    <Sheet title={label('title')} onClose={onClose}>
      <p class="muted">{(text.range as (a: string, b: string) => string)(dayMonth(week.from), dayMonth(week.to))}</p>
      <div class="grid-2 enter">
        <Stat value={<CountUp value={week.pushups} />} label={label('pushups')} />
        <Stat value={<CountUp value={week.trainingDays} />} label={label('days')} />
        <Stat value={<CountUp value={week.minutes} />} label={label('minutes')} />
        <Stat value={week.km >= 0.1 ? fixed(week.km, 1) : num(0)} label={label('km')} />
        <Stat value={<CountUp value={week.xp} />} label={label('xp')} />
      </div>
      <p>{format('compare', week.pushups - week.previousPushups)}</p>
      {week.newRecord ? <p class="accent">{format('record', week.newRecord)}</p> : null}
      <p class="panel outline">{text.tips[week.tip]}</p>
      <Button
        block
        icon="share"
        onClick={() =>
          void shareWeekCard({
            pushups: week.pushups,
            days: week.trainingDays,
            minutes: week.minutes,
            record: derived.value.stats.record,
          })
        }
      >
        {progress.shareWeek}
      </Button>
    </Sheet>
  );
}
