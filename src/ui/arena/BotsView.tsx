/** Choosing a bot: the roster, strongest at the bottom, and the profile of one with a challenge button. */
import { useEffect, useState } from 'preact/hooks';
import { arenaMatches, arenaStanding, listBotChoices } from '../../data/arena';
import { href, route } from '../../app/router';
import { botById, type Bot } from '../../domain/arena/bots';
import { ratePreview } from '../../domain/arena/elo';
import { stepAt, stepForElo } from '../../domain/arena/ranks';
import { MATCH_FORMATS, type MatchFormat } from '../../domain/arena/types';
import { arenaBots } from '../../i18n/arena-bots.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { num } from '../../i18n/format';
import { arenaStory } from '../../i18n/arena-story.de';
import { Button, Segmented } from '../components/base';
import { Icon } from '../design/icons';
import { fightHash } from './contract';
import { RankCrest } from './Crest';
import { lastFormat } from './DuelView';
import { ArenaTop, Avatar, BotChip, clack, css, Hollow, useRoll } from './parts';

type Filter = 'fitting' | 'easier' | 'harder' | 'all';

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`;

const formatOf = (): MatchFormat => {
  const wanted = route.value.params.get('format') as MatchFormat | null;
  return wanted && MATCH_FORMATS.includes(wanted) ? wanted : lastFormat();
};

let lastFilter: Filter = 'fitting';

export function BotsView() {
  const [filter, setFilter] = useState<Filter>(lastFilter);
  const elo = arenaStanding.value.elo;
  const all = listBotChoices();
  const shown = all.filter((c) =>
    filter === 'all' ? true : filter === 'easier' ? c.diff < -50 : filter === 'harder' ? c.diff > 50 : Math.abs(c.diff) <= 200,
  );
  const format = formatOf();
  const pick = (f: Filter) => {
    lastFilter = f;
    setFilter(f);
  };
  // In "Alle" the list starts where the own strength is.
  useEffect(() => {
    if (filter !== 'all') return;
    const near = [...document.querySelectorAll<HTMLElement>('.ar-bot-row')].find((el) => Number(el.dataset.elo) >= elo - 40);
    near?.scrollIntoView({ block: 'center' });
  }, [filter, elo]);

  return (
    <>
      <ArenaTop title={text.nav.bots} />
      <p class="voice ar-lead">{text.bots.lead}</p>
      <Segmented
        label={text.nav.bots}
        value={filter}
        onChange={pick}
        options={[
          { value: 'fitting', label: text.bots.fitting },
          { value: 'easier', label: text.bots.easier },
          { value: 'harder', label: text.bots.harder },
          { value: 'all', label: text.bots.all },
        ]}
      />
      <div class="ar-bots-wrap">
        <p class="ar-column-head">{text.bots.stake}</p>
        {shown.length === 0 && <Hollow art={<Icon name="target" size={44} />} title={text.bots.empty} />}
        <ul class="ar-bots" key={filter}>
          {shown.map((c, i) => {
            const step = stepAt(stepForElo(c.bot.elo));
            return (
              <li key={c.bot.id} style={css({ '--i': Math.min(i, 9) })}>
                <a class={`ar-bot-row${c.fair ? ' fair' : ''}`} data-elo={c.bot.elo} href={href('arena', { view: 'bot', id: c.bot.id, format })}>
                  <Avatar src={c.bot.avatar} name={c.bot.name} seed={c.bot.id} size={52} />
                  <span class="grow">
                    <strong class="ellipsis">{c.bot.name}</strong>
                    <span class="ar-bot-meta">
                      <RankCrest tier={step.tier.key} size={18} />
                      <b class="num">{num(c.bot.elo)}</b>
                      <BotChip />
                    </span>
                  </span>
                  <span class="ar-stake num">
                    <b>{signed(c.win)}</b>
                    <b class="down">{signed(c.loss)}</b>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

function headToHead(bot: Bot) {
  const games = arenaMatches.value.filter((m) => m.opponent.kind === 'bot' && m.opponent.id === bot.id);
  const count = (o: string) => games.filter((m) => m.result.outcome === o).length;
  return { games: games.length, wins: count('win'), draws: count('draw'), losses: count('loss') };
}

export function BotView() {
  const bot = botById(route.value.params.get('id') ?? '');
  const [format, setFormat] = useState<MatchFormat>(formatOf);
  const standing = arenaStanding.value;
  const botElo = useRoll(bot?.elo ?? 0, 600, 800, 200);
  const preview = ratePreview(standing.elo, bot?.elo ?? 0, standing.games);
  const chance = useRoll(Math.round(preview.winChance * 100), 0, 900, 300);
  if (!bot) {
    return (
      <>
        <ArenaTop title={text.nav.bots} />
        <Hollow art={<Icon name="ghost" size={44} />} title={text.bots.unknown} />
      </>
    );
  }
  const step = stepAt(stepForElo(bot.elo));
  const about = arenaBots[bot.id];
  const record = headToHead(bot);
  return (
    <>
      <ArenaTop title="" />
      <section class="ar-portrait">
        <div class="ar-portrait-pic">
          <Avatar src={bot.avatar} name={bot.name} seed={bot.id} size={132} />
          <RankCrest tier={step.tier.key} division={step.division} size={50} class="ar-portrait-crest" />
        </div>
        <h2>
          {bot.name}
          <BotChip />
        </h2>
        {about && <p class="voice">{about.bio}</p>}
      </section>

      <dl class="ar-figures num">
        <div>
          <dt>{step.label}</dt>
          <dd class="display">{num(botElo)}</dd>
        </div>
        <div>
          <dt>{text.bots.chance}</dt>
          <dd class="display">{chance} %</dd>
        </div>
      </dl>

      <dl class="ar-stakes num">
        <div>
          <dt>{text.bots.win}</dt>
          <dd>{signed(preview.win)}</dd>
        </div>
        <div>
          <dt>{text.bots.draw}</dt>
          <dd>{signed(preview.draw)}</dd>
        </div>
        <div>
          <dt>{text.bots.loss}</dt>
          <dd>{signed(preview.loss)}</dd>
        </div>
      </dl>

      <div class="stack">
        <Segmented label={text.nav.duel} value={format} onChange={setFormat} options={MATCH_FORMATS.map((f) => ({ value: f, label: arenaStory.formats[f].name }))} />
        <p class="voice ar-note">{arenaStory.formats[format].rule}</p>
      </div>

      <Button variant="primary" block icon="bolt" href={fightHash({ kind: 'duel', format, opponent: 'bot', botId: bot.id })} onClick={clack}>
        {text.bots.challenge}
      </Button>

      <section class="ar-versus-record">
        <h3>{text.bots.yourRecord}</h3>
        <p class="muted small">{record.games ? text.bots.recordLine(record.wins, record.draws, record.losses) : text.bots.never}</p>
        {record.games > 0 && (
          <span class="ar-record-bar" aria-hidden="true">
            {record.wins > 0 && <i class="w" style={{ flexGrow: record.wins }} />}
            {record.draws > 0 && <i class="d" style={{ flexGrow: record.draws }} />}
            {record.losses > 0 && <i class="l" style={{ flexGrow: record.losses }} />}
          </span>
        )}
        {about && <p class="muted tiny">{about.place}</p>}
      </section>
    </>
  );
}
