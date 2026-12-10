/** The loot chests in the Schmiede: how many wait, the shelf to open them, and how to earn the next ones. */
import { useState } from 'preact/hooks';
import { href } from '../../app/router';
import { derived } from '../../data/store';
import { weekStart } from '../../domain/dates';
import { CHEST_TABLE, QUESTS_FOR_CHEST, TRAINING_XP_FOR_CHEST, trainingXpByDay, type Chest, type ChestKind } from '../../domain/loot';
import { challenge as challengeText } from '../../i18n/de';
import { loot as text } from '../../i18n/loot.de';
import { unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Icon } from '../design/icons';
import { closedChests } from './actions';
import { ChestArt } from './ChestArt';
import { ChestOpener, chestWhen } from './ChestOpener';
import '../design/loot.css';

interface Way {
  kind: ChestKind;
  title: string;
  note: string;
  link: string;
  /** 0..1 */
  ratio: number;
  done: boolean;
}

function Ways() {
  const d = derived.value;
  const xpToday = trainingXpByDay(d.xp.entries).get(d.today) ?? 0;
  const quests = d.quests.filter((q) => q.done).length;
  // The challenge is booked (and earns its chest) once per week.
  const week = weekStart(d.today);
  const weekDone = d.xp.entries.some((e) => e.reason === 'challenge' && weekStart(e.day) === week);
  const ways: Way[] = [
    {
      kind: 'training',
      title: text.wayTraining,
      note: text.wayTrainingNote,
      link: href('training'),
      ratio: xpToday / TRAINING_XP_FOR_CHEST,
      done: xpToday >= TRAINING_XP_FOR_CHEST,
    },
    {
      kind: 'quest',
      title: text.wayQuests,
      note: text.of(quests, QUESTS_FOR_CHEST),
      link: href('heute'),
      ratio: quests / QUESTS_FOR_CHEST,
      done: quests >= QUESTS_FOR_CHEST,
    },
    {
      kind: 'week',
      title: text.wayWeek,
      note: challengeText[d.challenge.id](d.challenge.target),
      link: href('heute'),
      ratio: d.challenge.progress / d.challenge.target,
      done: weekDone,
    },
  ];
  return (
    <ul class="loot-ways">
      {ways.map((w) => (
        <li key={w.kind} class={w.done ? 'done' : ''}>
          <a href={w.link}>
            <ChestArt kind={w.kind} size={52} />
            <span class="way-text">
              <strong>{w.title}</strong>
              <small>{w.note}</small>
              <span class="way-bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${w.done ? 1 : Math.min(1, w.ratio)})` }} />
              </span>
            </span>
            {w.done ? (
              <span class="way-state">
                <Icon name="check" size={18} />
                {text.done}
              </span>
            ) : (
              <Icon name="right" size={20} />
            )}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function LootSection() {
  const chests = closedChests();
  const { today } = derived.value;
  const [opener, setOpener] = useState<{ chests: Chest[]; all: boolean }>();
  const [more, setMore] = useState(false);
  const open = (list: Chest[], all: boolean) => {
    unlockAudio();
    haptics.tap();
    setOpener({ chests: list, all });
  };
  return (
    <section class={`loot${chests.length ? ' waiting' : ''}`} aria-label={text.title}>
      <div class="loot-head">
        <h2>{text.title}</h2>
        {chests.length > 1 && (
          <button type="button" class="loot-all" onClick={() => open(chests, true)}>
            {text.openAll}
          </button>
        )}
        <b class="loot-badge num" aria-label={text.count(chests.length)}>
          {chests.length}
        </b>
      </div>
      <p class={chests.length ? 'loot-count' : 'small muted'}>{chests.length ? text.waiting(chests.length) : text.none}</p>
      {chests.length > 0 && (
        <ul class="loot-shelf">
          {chests.map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                class="loot-chest"
                onClick={() => open([c, ...chests.filter((o) => o !== c)], false)}
                aria-label={text.openOne(text.kinds[c.kind], chestWhen(c, today))}
                style={{ '--i': i }}
              >
                <ChestArt kind={c.kind} size={96} />
                <strong>{text.kinds[c.kind]}</strong>
                <small>{chestWhen(c, today)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" class="loot-rules" aria-expanded={more} onClick={() => setMore(!more)}>
        {text.moreTitle}
      </button>
      {more && (
        <div class="stack-s">
          <Ways />
          <ul class="bullets">
            {(Object.keys(CHEST_TABLE) as ChestKind[]).map((kind) => {
              const row = CHEST_TABLE[kind];
              return <li key={kind}>{text.rule(kind, row.min, row.max, row.shield, row.title)}</li>;
            })}
          </ul>
          <p class="small muted">{text.honest}</p>
        </div>
      )}
      {opener && <ChestOpener chests={opener.chests} all={opener.all} onClose={() => setOpener(undefined)} />}
    </section>
  );
}
