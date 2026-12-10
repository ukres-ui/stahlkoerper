/** All duels, newest first, grouped by day. */
import { href } from '../../app/router';
import { arenaMatches, arenaRank, arenaStanding } from '../../data/arena';
import { today } from '../../data/store';
import { botById } from '../../domain/arena/bots';
import type { MatchRecord } from '../../domain/arena/types';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { num, relativeDay, time } from '../../i18n/format';
import { Button } from '../components/base';
import { RankCrest } from './Crest';
import { VsBolt } from './HubView';
import { ArenaTop, Avatar, BotChip, css, Hollow } from './parts';

function Row({ match, delta, index }: { match: MatchRecord; delta?: number; index: number }) {
  const bot = match.opponent.kind === 'bot' ? botById(match.opponent.id) : undefined;
  const { outcome, format, me, opponent } = match.result;
  return (
    <li class={`ar-duel ${outcome}`} style={css({ '--i': Math.min(index, 10) })}>
      <Avatar src={bot?.avatar} name={match.opponent.name} seed={match.opponent.id} size={46} />
      <span class="grow">
        <span class="ar-duel-name">
          <strong class="ellipsis">{match.opponent.name}</strong>
          {match.opponent.kind === 'bot' && <BotChip />}
        </span>
        <span class="ar-duel-sub num">
          {arenaStory.formats[format].name}, {time(match.at)}
        </span>
        {(match.flagged || !match.ranked) && <span class="ar-duel-sub">{match.flagged ? text.history.flagged : text.history.unrated}</span>}
      </span>
      <span class="ar-duel-score num">
        <b>
          {num(me.score)}:{num(opponent.score)}
        </b>
        <em>
          {text.history[outcome]}
          {delta !== undefined && match.ranked && !match.flagged && ` ${delta >= 0 ? '+' : '−'}${Math.abs(delta)}`}
        </em>
      </span>
    </li>
  );
}

export function HistoryView() {
  const matches = arenaMatches.value.slice(-80).reverse();
  const { stats, history } = arenaStanding.value;
  const deltas = new Map(history.map((p) => [p.matchId, p.delta]));
  const days: { day: string; list: MatchRecord[] }[] = [];
  for (const m of matches) {
    const last = days[days.length - 1];
    if (last?.day === m.day) last.list.push(m);
    else days.push({ day: m.day, list: [m] });
  }
  let index = 0;

  return (
    <>
      <ArenaTop title={text.nav.history} />
      {!matches.length ? (
        <Hollow
          art={
            <span class="ar-empty-duel">
              <RankCrest tier={arenaRank.value.step.tier.key} size={84} />
              <VsBolt />
              <b>?</b>
            </span>
          }
          title={text.history.emptyTitle}
          action={
            <Button variant="primary" icon="bolt" href={href('arena', { view: 'kampf' })}>
              {text.history.toDuel}
            </Button>
          }
        >
          {text.history.empty}
        </Hollow>
      ) : (
        <>
          <section class="ar-balance">
            <dl class="ar-stakes">
              <div class="up">
                <dt>{text.rank.wins}</dt>
                <dd class="num">{num(stats.wins)}</dd>
              </div>
              <div>
                <dt>{text.bots.draw}</dt>
                <dd class="num">{num(stats.draws)}</dd>
              </div>
              <div class="down">
                <dt>{text.history.losses}</dt>
                <dd class="num">{num(stats.losses)}</dd>
              </div>
            </dl>
          </section>
          {days.map((group) => (
            <section key={group.day}>
              <h2 class="ar-day">{relativeDay(group.day, today.value)}</h2>
              <ul class="ar-duels">
                {group.list.map((m) => (
                  <Row key={m.id} match={m} delta={deltas.get(m.id)} index={index++} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}
