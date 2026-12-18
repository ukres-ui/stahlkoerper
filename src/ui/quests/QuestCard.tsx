/** One quest as a card: a symbol in the colour of its area, title, what to do, how far, what it pays. */
import { GAME } from '../../domain/gamification.config';
import type { Quest } from '../../domain/quest-data';
import { kinds, quests as text, titleOf } from '../../i18n/quests.v3.de';
import { Icon } from '../design/icons';
import { areaOf, levelOf, LOOK } from './look';
import '../design/quests.css';

/** How far a quest is, 0 to 1. A quest with parts counts the parts by their own share. */
export function ratioOf(q: Quest): number {
  if (q.parts?.length) return q.parts.reduce((sum, p) => sum + Math.min(1, p.progress / p.target), 0) / q.parts.length;
  return q.target > 0 ? Math.min(1, q.progress / q.target) : 0;
}

const LEVEL_DOTS = { easy: 1, normal: 2, hard: 3 } as const;

export function LevelTag({ level }: { level: keyof typeof LEVEL_DOTS }) {
  return (
    <span class="qs-level" data-level={level} aria-label={text.levels[level]}>
      <span class="qs-dots" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <i key={i} class={i <= LEVEL_DOTS[level] ? 'on' : ''} />
        ))}
      </span>
      {text.levels[level]}
    </span>
  );
}

export function QuestCard({ quest, trip, onGo }: { quest: Quest; /** Name of the place a running trip leads to. */ trip?: string; onGo: () => void }) {
  const kind = kinds[quest.id];
  const look = LOOK[quest.id];
  const area = areaOf(quest);
  const level = levelOf(quest);
  const ratio = ratioOf(quest);
  const count = kind.count?.(quest);
  const title = titleOf(quest);
  return (
    <a class={`qs-card qs-${area}${quest.main ? ' main' : ''}${quest.done ? ' done' : ''}`} href={look.to(quest)} onClick={onGo}>
      <span class="qs-mark">
        <Icon name={quest.done ? 'check' : look.icon} size={22} />
      </span>
      <span class="qs-body">
        <span class="qs-top">
          <span class="qs-title">{title}</span>
          <LevelTag level={level} />
        </span>
        <span class="qs-what">{kind.what(quest)}</span>
        {trip && quest.id === 'wayKm' && !quest.done && <span class="qs-trip">{text.journey(trip)}</span>}
        <span class="qs-line" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
          <i style={{ width: `${ratio * 100}%` }} />
        </span>
        <span class="qs-foot">
          <span class="qs-count num">{quest.done ? text.done : (count ?? '')}</span>
          <span class="qs-reward">
            <span>{text.xp(GAME.xp.quest)}</span>
            {quest.funken ? <b class="qs-funken">{text.funken(quest.funken)}</b> : null}
          </span>
        </span>
      </span>
    </a>
  );
}
