/** The sixpack program at a glance: six segments that fill with every level. */
import { useEffect, useState } from 'preact/hooks';
import { appData, derived } from '../../data/store';
import { weekStart } from '../../domain/dates';
import { SIXPACK } from '../../domain/programs';
import { dyn } from '../../i18n/dynamic.de';
import { Button } from '../components/base';
import { keep, recall } from '../remember';
import { Abs } from './Abs';
import { Changes } from './Changes';
import { stillTired } from './FocusSection';
import { newsOf } from './LevelUp';
import { buildAny, sixpackNow } from './plan';
import '../design/dynamic.css';

const WEEK_GOAL = 3;

export function SixpackCard({ onOpen, planned }: { onOpen: () => void; planned?: boolean }) {
  const d = derived.value;
  const now = sixpackNow();
  const core = appData.value.sessions.filter((w) => w.templateId.startsWith('core'));
  const from = weekStart(d.today);
  const week = new Set(core.filter((w) => w.day >= from && w.day <= d.today).map((w) => w.day)).size;
  const doneToday = core.some((w) => w.day === d.today);
  const progress = (now.level - 1 + now.inLevel / SIXPACK.perLevel) / SIXPACK.maxLevel;
  // Risen since the card was last seen: the plates flare up once.
  const [risen] = useState(() => {
    const seen = recall('six-level', 0);
    return seen > 0 && now.level > seen;
  });
  useEffect(() => keep('six-level', now.level), [now.level]);
  const brings = now.toNext ? newsOf(now.level + 1) : [];

  return (
    <section class={risen ? 'panel tr-six risen' : 'panel tr-six'} aria-labelledby="six-title">
      <div class="tr-six-top">
        <Abs progress={progress} label={dyn.levelAria(now.level)} ignite={risen} />
        <div class="grow">
          <p class="voice tr-kicker">{planned ? dyn.today : dyn.sixTitle}</p>
          <h2 id="six-title" class="six-level display">
            {dyn.level(now.level)}
          </h2>
          {risen && <p class="six-new">{dyn.levelNew}</p>}
          <p class="small muted">{dyn.toNext(now.toNext, now.level)}</p>
          <p class="six-week">
            {Array.from({ length: WEEK_GOAL }, (_, i) => (
              <i key={i} class={i < week ? 'on' : undefined} aria-hidden="true" />
            ))}
            <span class="tiny muted">{dyn.weekDays(week, WEEK_GOAL)}</span>
          </p>
        </div>
      </div>
      {brings.length > 0 && <p class="six-brings tiny">{dyn.levelBrings(now.level + 1, brings.join(', '))}</p>}
      {!doneToday && stillTired('sixpack') && <p class="voice small muted">{dyn.sixFresh}</p>}
      {doneToday ? <p class="small muted">{dyn.sixRest}</p> : <Changes targets={buildAny('core')?.targets} limit={2} />}
      <Button variant={doneToday || !planned ? 'ghost' : 'primary'} block icon={doneToday ? 'check' : 'play'} onClick={onOpen}>
        {doneToday ? dyn.sixAgain : dyn.sixStart}
      </Button>
    </section>
  );
}
