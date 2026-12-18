/** The quests of the day as a sheet: how far the day is, the main quest, the others to choose from, the weekly series. */
import { derived } from '../../data/store';
import { SERIES } from '../../domain/quest-rewards';
import type { QuestWeek } from '../../domain/quest-state';
import { quests as text } from '../../i18n/quests.v3.de';
import { Sheet } from '../components/overlay';
import { Icon } from '../design/icons';
import { QuestCard } from './QuestCard';
import { areaOf, prime, runningTrip } from './look';
import '../design/quests.css';

function Series({ week }: { week: QuestWeek }) {
  const last = SERIES.stages.length;
  return (
    <section class="qs-series" aria-label={text.series}>
      <div class="qs-series-head">
        <span class="qs-series-mark">
          <Icon name={week.reached >= last ? 'check' : 'trophy'} size={22} />
        </span>
        <span class="qs-series-text">
          <span class="qs-title">{text.series}</span>
          <span class="qs-what">{week.reached >= last ? text.seriesDone : text.seriesWhat}</span>
          <span class="qs-count num">{text.seriesCount(week.mainDays)}</span>
        </span>
      </div>
      <ol class="qs-stages">
        {SERIES.stages.map((need, i) => {
          const reached = week.mainDays >= need;
          return (
            <li key={need} class={reached ? 'reached' : ''}>
              <span class="qs-node">{reached ? <Icon name="check" size={16} /> : <b class="num">{need}</b>}</span>
              <span class="qs-stage-name">{text.seriesStage(i + 1)}</span>
              <span class="qs-stage-pays">{text.funken(SERIES.funken[i]!)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function QuestSheet({ onClose }: { onClose: () => void }) {
  const d = derived.value;
  const list = d.quests;
  const state = d.questState;
  const done = list.filter((q) => q.done).length;
  const main = list.find((q) => q.main);
  const others = list.filter((q) => !q.main);
  const trip = runningTrip();
  const go = () => {
    prime();
    onClose();
  };
  // The quests of the first version (an old day) have no main quest, no Funken and no series.
  const modern = main !== undefined;
  return (
    <Sheet title={text.sheet} onClose={onClose}>
      <div class="qs-sum">
        <p class="qs-sum-line">
          <b class="num">{done}</b>
          <span class="num">/ {list.length}</span>
          <small>{text.summaryWord}</small>
        </p>
        <div class="qs-segments" aria-hidden="true">
          {list.map((q) => (
            <i key={q.id} class={`qs-${areaOf(q)}${q.done ? ' on' : ''}`} />
          ))}
        </div>
        {modern && (
          <p class="qs-note">
            {state.today.allDone ? text.dayBonusDone(state.today.bonus) : text.dayBonus(state.today.bonus)}
          </p>
        )}
        {modern && state.today.funken > 0 && <p class="qs-note">{text.todayEarned(state.today.funken)}</p>}
        {modern && state.today.chain > 0 && (
          <p class="qs-note">
            {text.chain(state.today.chain)}. {text.chainHint}
          </p>
        )}
        <p class="qs-note">{text.intro}</p>
      </div>

      {main && (
        <>
          <h3 class="qs-head">{text.mainHead}</h3>
          <QuestCard quest={main} trip={trip} onGo={go} />
        </>
      )}
      <h3 class="qs-head">{modern ? text.offersHead : text.sheet}</h3>
      <div class="qs-list">
        {others.map((q) => (
          <QuestCard key={q.id} quest={q} trip={trip} onGo={go} />
        ))}
      </div>

      {modern && (
        <>
          <h3 class="qs-head">{text.weekHead}</h3>
          <Series week={state.week} />
        </>
      )}
    </Sheet>
  );
}
