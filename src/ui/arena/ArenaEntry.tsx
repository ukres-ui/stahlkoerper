/** The way into the arena from other pages: own rank sign, rank name, rating and one line about what waits there. */
import '../design/arena.css';
import { href } from '../../app/router';
import { arenaRank, arenaStanding } from '../../data/arena';
import { arenaUi as text } from '../../i18n/arena.de';
import { num } from '../../i18n/format';
import { Icon } from '../design/icons';
import { RankCrest } from './Crest';
import { strike } from './parts';

export function ArenaEntry() {
  const { step } = arenaRank.value;
  const elo = arenaStanding.value.elo;

  return (
    <a class="ar-entry" href={href('arena')} onClick={(e) => strike(e, 0)}>
      <RankCrest tier={step.tier.key} division={step.division} size={52} />
      <span class="grow">
        <strong>{text.title}</strong>
        <span>{text.entry.sub}</span>
        <span class="ar-entry-rank num">
          {step.label}, {num(elo)} {text.hub.elo}
        </span>
      </span>
      <Icon name="right" size={22} class="muted" />
    </a>
  );
}
