/** The way into the arena from the home page: own crest, rank and the boss that is waiting. */
import '../design/arena.css';
import { href } from '../../app/router';
import { arenaCampaign, arenaRank, arenaStanding } from '../../data/arena';
import { bossById, BOSSES } from '../../domain/arena/bosses';
import { arenaUi as text } from '../../i18n/arena.de';
import { num } from '../../i18n/format';
import { Icon } from '../design/icons';
import { Embers } from '../fx/Embers';
import { RankCrest, tierColor } from './Crest';
import { asset, css, strike } from './parts';

export function ArenaEntry() {
  const { step } = arenaRank.value;
  const elo = arenaStanding.value.elo;
  const next = arenaCampaign.value.find((s) => s.status === 'open')?.stage;
  const boss = next ? bossById(`boss${next.chapter}`)! : BOSSES[BOSSES.length - 1]!;

  return (
    <a class="ar-entry" href={href('arena')} style={css({ '--metal': tierColor(step.tier.key) })} onClick={(e) => strike(e, 16)}>
      <span class="ar-entry-art" aria-hidden="true">
        <img src={asset(boss.image)} alt="" loading="lazy" decoding="async" />
      </span>
      <Embers count={7} />
      <span class="ar-entry-crest">
        <RankCrest tier={step.tier.key} division={step.division} size={76} shine />
      </span>
      <span class="ar-entry-text">
        <strong>{text.title}</strong>
        <span>{text.entry.sub}</span>
        <span class="ar-entry-rank num">
          {step.label}, {num(elo)} {text.hub.elo}
        </span>
      </span>
      <span class="ar-entry-go" aria-hidden="true">
        <Icon name="right" size={24} />
      </span>
    </a>
  );
}
