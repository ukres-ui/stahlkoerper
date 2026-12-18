/**
 * Du (Version 2): the level as a ring with the Funken next to it, the Stahl-Bilanz card with the last seven days,
 * and everything personal in one calm list.
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { href } from '../../app/router';
import { appData, derived, profile } from '../../data/store';
import { fromDayKey, lastDays } from '../../domain/dates';
import { rankIndex } from '../../domain/level';
import { sumEntries } from '../../domain/nutrition';
import { ranks } from '../../i18n/de';
import { du as text } from '../../i18n/du.de';
import { duV2 } from '../../i18n/du.v2.de';
import { farbe } from '../../i18n/farbe.v3.de';
import { focusName } from '../../i18n/dynamic.de';
import { num, shortWeekday } from '../../i18n/format';
import { AreaHead, type Tone } from '../components/Area';
import { Button, Page } from '../components/base';
import { IS_BETA } from '../../channel';
import { beta } from '../../i18n/beta.de';
import { Icon, type IconName } from '../design/icons';
import '../design/du.css';
import { Story } from '../fx/Story';
import { weakSpots } from '../muscles/weak';
import { LevelRing } from '../progress/LevelRing';

const monthName = new Intl.DateTimeFormat('de-DE', { month: 'long' });

/** One calm line: its symbol sits in a soft disc of the colour of its area (like the rows on Heute). */
function Item({
  icon,
  title,
  sub,
  to,
  trailing,
  tone = 'neutral',
}: {
  icon: IconName;
  title: string;
  sub: string;
  to: string;
  trailing?: ComponentChildren;
  tone?: Tone;
}) {
  return (
    <li class={`du-item tone-${tone}`}>
      <a class="du-main" href={to}>
        <Icon name={icon} size={26} />
        <span class="grow">
          <b>{title}</b>
          <span>{sub}</span>
        </span>
        {!trailing && <Icon name="right" size={20} class="muted" />}
      </a>
      {trailing}
    </li>
  );
}

/** The last seven days as bars: a day with training is white, a rest day is a short stub. */
function Week() {
  const d = derived.value;
  const days = lastDays(d.today, 7);
  const reps = days.map((day) => d.stats.pushByDay.get(day) ?? 0);
  const trained = days.map((day) => d.stats.trainingDays.has(day));
  const top = Math.max(1, ...reps);
  const label = days.map((day, i) => `${shortWeekday(day)} ${reps[i] ? num(reps[i]!) : trained[i] ? duV2.bilanz.done : duV2.bilanz.rest}`).join(', ');
  return (
    <div class="du-week" role="img" aria-label={duV2.bilanz.chart(label)}>
      {days.map((day, i) => (
        <span key={day} class={`du-day${day === d.today ? ' now' : ''}`} aria-hidden="true">
          <span class="du-bar">
            <i class={trained[i] ? 'on' : ''} style={{ height: `${trained[i] ? Math.max(30, Math.round((reps[i]! / top) * 100)) : 0}%`, '--i': i }} />
          </span>
          <em>{shortWeekday(day).charAt(0)}</em>
        </span>
      ))}
    </div>
  );
}

export function DuPage() {
  const d = derived.value;
  const data = appData.value;
  const [bilanz, setBilanz] = useState(false);

  const rank = ranks[rankIndex(d.level.level)]!;
  const trainedDays = lastDays(d.today, 7).filter((day) => d.stats.trainingDays.has(day)).length;

  // Food: what was eaten today, against the goal (no calorie goal for minors).
  const eaten = sumEntries(data.food.filter((e) => e.day === d.today)).kcal;
  const goal = d.goals.energy.minor ? undefined : d.goals.energy.kcal;
  const foodSub = profile.value.foodEnabled ? duV2.food.today(Math.round(eaten), goal ? Math.round(goal) : undefined) : text.food.sub;

  const weak = weakSpots(data.sets, d.stats.implausibleSets, d.today);
  const musclesSub = weak?.length ? duV2.muscles.missing(weak.map((w) => focusName[w.group])) : text.muscles.sub;

  const record = d.stats.record;
  const wegSub = record >= 100 ? duV2.weg.done : record > 0 ? duV2.weg.sub(record, Math.min(100, (Math.floor(record / 10) + 1) * 10)) : duV2.weg.none;

  return (
    <Page title={<span class="pg-title">{text.title}</span>}>
      <div class="du-top">
        <a class="du-level" href={href('fortschritt', { tab: 'badges' })}>
          <LevelRing level={d.level.level} ratio={d.level.ratio} />
          <span class="grow du-who">
            <strong>{duV2.level(d.level.level, rank)}</strong>
            <span>{duV2.xpTo(d.level.toNext, d.level.level + 1)}</span>
          </span>
        </a>
        <a class="du-funken tone-funken" href={href('schmiede')} aria-label={duV2.funkenLabel(d.funken.balance)}>
          <Icon name="spark" size={18} />
          <span class="num">{num(d.funken.balance)}</span>
        </a>
      </div>

      {IS_BETA && <p class="voice du-beta">{beta.line}</p>}

      <section class="panel du-bilanz">
        <span class="voice du-kicker">{monthName.format(fromDayKey(d.today))}</span>
        <div class="row between du-bilanz-head">
          <h2>{duV2.bilanz.title}</h2>
          <span class="muted tiny num">{duV2.bilanz.days(trainedDays)}</span>
        </div>
        <Week />
        <Button variant="primary" small block onClick={() => setBilanz(true)}>
          {duV2.bilanz.open}
        </Button>
      </section>

      <section class="du-areas">
        <AreaHead>{farbe.du.areas}</AreaHead>
        <ul class="du-list">
          <Item icon="pulse" title={text.progress.title} sub={text.progress.sub} to={href('fortschritt')} />
          <Item
            icon="food"
            tone="essen"
            title={text.food.title}
            sub={foodSub}
            to={href('essen')}
            trailing={
              <a class="du-pill" href={href('scanner')} aria-label={duV2.food.barcodeLabel}>
                <Icon name="barcode" size={18} />
                {duV2.food.barcode}
              </a>
            }
          />
          <Item icon="body" tone="warm" title={text.muscles.title} sub={musclesSub} to={href('muskeln')} />
          <Item icon="peak" tone="kraft" title={text.weg.title} sub={wegSub} to={href('weg')} />
          <Item icon="sparkles" tone="funken" title={text.forge.title} sub={text.forge.sub} to={href('schmiede')} />
          <Item icon="sliders" title={text.settings.title} sub={text.settings.sub} to={href('einstellungen')} />
        </ul>
      </section>

      {bilanz && <Story onClose={() => setBilanz(false)} />}
    </Page>
  );
}
