/** The hall of the arena (Version 2 "Tinte"): the own rank, the fight, the next boss, the top of the world and a calm list. */
import { useEffect, useState } from 'preact/hooks';
import {
  arenaCampaign,
  arenaCampaignRows,
  arenaLeagueRows,
  arenaMatches,
  arenaProfile,
  arenaRank,
  arenaStanding,
  arenaTitles,
  currentLeague,
} from '../../data/arena';
import { appData, today } from '../../data/store';
import { href } from '../../app/router';
import { BOTS } from '../../domain/arena/bots';
import { bossById, BOSSES } from '../../domain/arena/bosses';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { arenaV2 as v2 } from '../../i18n/arena.v2.de';
import { farbe } from '../../i18n/farbe.v3.de';
import { num } from '../../i18n/format';
import { AreaHead, AreaSection } from '../components/Area';
import { Button, IconButton } from '../components/base';
import { Icon } from '../design/icons';
import { RankCrest } from './Crest';
import { BoardRow, topAndMe, useWorld } from './world';
import { ArenaRow, clack, css, useRoll } from './parts';

const SEEN = 'stahl.arena.elo';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`;

/** Rank sign, rank name, rating and the way to the next step. */
function RankCard() {
  const standing = arenaStanding.value;
  const rank = arenaRank.value;
  const profile = arenaProfile.value;
  const { step, progress } = rank;
  const next = progress.next;
  const [seen] = useState(() => Number(localStorage.getItem(SEEN)) || standing.elo);
  const delta = standing.elo - seen;
  const elo = useRoll(standing.elo, delta ? seen : standing.elo, 1000, 300);
  useEffect(() => localStorage.setItem(SEEN, String(standing.elo)), [standing.elo]);
  const title = profile.title && arenaTitles.value.includes(profile.title) ? arenaStory.titles[profile.title] : undefined;
  const danger = progress.inDanger && progress.demotesBelow !== undefined;

  return (
    <a class="ar-rank" href={href('arena', { view: 'rang' })}>
      <RankCrest tier={step.tier.key} division={step.division} size={76} />
      <span class="grow">
        <b class="ar-rank-name">{step.label}</b>
        <span class="ar-rank-elo num">
          {num(elo)} {text.hub.elo}
          {delta !== 0 && (
            <i class={`ar-delta ${delta > 0 ? 'up' : 'down'}`}>
              <Icon name={delta > 0 ? 'up' : 'down'} size={14} />
              {signed(delta).slice(1)}
            </i>
          )}
        </span>
        <span class={`ar-rank-next${danger ? ' warn' : ''}`}>
          {danger
            ? text.hub.inDanger(progress.demotesBelow!)
            : standing.games === 0
              ? text.hub.firstDuel
              : next
                ? v2.hub.toNext(progress.toNext, next.label)
                : text.hub.top}
        </span>
        {(profile.nickname || title) && (
          <span class="ar-rank-who">
            {profile.nickname}
            {title && <em class="voice">{title}</em>}
          </span>
        )}
        <span class="ar-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
          <i style={css({ '--f': Math.max(0.03, progress.fraction) })} />
        </span>
      </span>
    </a>
  );
}

/** You against someone unknown, and the one big button. */
function DuelCard() {
  const nickname = arenaProfile.value.nickname;
  const elo = arenaStanding.value.elo;
  return (
    <section class="panel ar-duelcard">
      <div class="ar-faceoff" aria-hidden="true">
        <span class="ar-fo">
          <span class="ar-ring">
            <Icon name="person" size={44} />
          </span>
          <b class="ellipsis">{nickname || text.duel.you}</b>
          <em class="num">{num(elo)}</em>
        </span>
        <span class="voice ar-versus">{v2.hub.versus}</span>
        <span class="ar-fo">
          <span class="ar-ring dashed">
            <b>?</b>
          </span>
          <b>{v2.hub.unknown}</b>
          <em>{v2.hub.searching}</em>
        </span>
      </div>
      <Button variant="primary" block icon="arena" href={href('arena', { view: 'kampf' })} onClick={clack}>
        {v2.hub.start}
      </Button>
      <p class="voice ar-note">{v2.hub.duelNote}</p>
    </section>
  );
}

/** The next enemy of the campaign as one row. */
function BossRow() {
  const stages = arenaCampaign.value;
  const open = stages.find((s) => s.status === 'open')?.stage;
  const done = stages.filter((s) => s.status === 'cleared').length;
  const chapter = open?.chapter ?? BOSSES.length;
  const boss = open ? bossById(`boss${open.chapter}`)! : BOSSES[BOSSES.length - 1]!;
  const name = open ? (open.minion ? (arenaStory.minions[open.minion]?.name ?? open.name) : boss.name) : boss.name;
  const left = open ? stages.filter((s) => s.stage.chapter === open.chapter && s.status !== 'cleared').length : 0;
  return (
    <ul class="ar-list">
      <ArenaRow
        to={href('arena', { view: 'bosse' })}
        lead={<span class="ar-badge voice">{ROMAN[chapter - 1] ?? chapter}</span>}
        title={<i class="voice">{open ? name : text.hub.bossTitle}</i>}
        sub={open ? v2.hub.bossLine(open.chapter, left) : text.hub.bossDone}
        value={text.hub.bossProgress(done, stages.length)}
      />
    </ul>
  );
}

/** The top of the world ranking, three names and the own place. Only when the server has an answer. */
function WorldTeaser() {
  const { state } = useWorld();
  const board = state.kind === 'ok' && state.board.entries.length ? state.board : undefined;
  if (!board) {
    return (
      <ul class="ar-list">
        <ArenaRow to={href('arena', { view: 'welt' })} icon="podium" title={text.nav.world} sub={text.world.lead} />
      </ul>
    );
  }
  const rows = topAndMe(board, arenaProfile.value.nickname);
  return (
    <section class="ar-teaser">
      <div class="ar-teaser-head">
        <AreaHead tone="arena">{v2.world.title}</AreaHead>
        <span class="muted tiny num">{v2.world.count(board.total)}</span>
      </div>
      <ol class="ar-board">
        {rows.map((r, i) =>
          r === 'gap' ? <li key={`gap${i}`} class="ar-gap" aria-hidden="true" /> : <BoardRow key={r.id} line={r} index={i} />,
        )}
      </ol>
      <a class="ar-more" href={href('arena', { view: 'welt' })}>
        {v2.world.all}
        <Icon name="right" size={18} />
      </a>
    </section>
  );
}

/** Week table, rooms and what happened last, as quiet rows. */
function Rows() {
  // currentLeague() only peeks, so read the signals it depends on to stay up to date.
  void arenaLeagueRows.value;
  void appData.value.sets;
  void today.value;
  const optIn = arenaProfile.value.leagueOptIn;
  const table = optIn ? currentLeague() : undefined;
  const leader = table ? Math.max(1, table.entries[0]?.reps ?? 1) : 1;
  const mine = table?.me?.reps ?? 0;
  const days = table ? Math.floor(table.endsInMs / 86_400_000) : 0;
  const hours = table ? Math.floor((table.endsInMs % 86_400_000) / 3_600_000) : 0;
  const titles = arenaTitles.value.length;
  const matches = arenaMatches.value;
  const last = matches[matches.length - 1];
  const point = last ? arenaStanding.value.history.find((p) => p.matchId === last.id) : undefined;

  return (
    <ul class="ar-list">
      <ArenaRow
        to={href('arena', { view: 'liga' })}
        icon="calendar"
        title={text.nav.league}
        sub={table?.me ? text.hub.leagueLine(table.me.place, table.size) : text.hub.leagueOff}
        value={table ? text.league.endsIn(text.league.left(days, hours)) : undefined}
        note={
          table && (
            <span class="ar-line thin" aria-hidden="true">
              <i style={css({ '--f': Math.min(1, mine / leader) })} />
            </span>
          )
        }
      />
      <ArenaRow to={href('arena', { view: 'gegner' })} icon="target" title={text.hub.bots} sub={v2.hub.botsSub(BOTS.length)} />
      <ArenaRow
        to={href('arena', { view: 'verlauf' })}
        icon="history"
        title={text.hub.history}
        sub={last ? v2.hub.lastDuel(text.history[last.result.outcome], `${last.result.me.score}:${last.result.opponent.score}`) : v2.hub.noDuel}
        value={point ? signed(point.delta) : undefined}
      />
      <ArenaRow to={href('arena', { view: 'titel' })} icon="medal" title={text.hub.titles} sub={titles ? v2.hub.titlesSub(titles) : v2.hub.noTitles} />
    </ul>
  );
}

export function HubView() {
  // Keeps the stored rows watched, the rows below read computed values from them.
  void arenaCampaignRows.value;
  return (
    <>
      <header class="page-head ar-top">
        <div class="grow">
          <p class="voice ar-kicker">{v2.hub.kicker}</p>
          <h1>{text.title}</h1>
        </div>
        <IconButton icon="help" label={text.helpLabel} href={href('arena', { view: 'hilfe' })} />
      </header>
      <AreaSection title={farbe.arena.rank} tone="arena">
        <RankCard />
      </AreaSection>
      <AreaSection title={farbe.arena.duel} tone="arena">
        <DuelCard />
      </AreaSection>
      <AreaSection title={farbe.arena.boss} tone="arena">
        <BossRow />
      </AreaSection>
      <WorldTeaser />
      <AreaSection title={farbe.arena.more} tone="arena">
        <Rows />
      </AreaSection>
    </>
  );
}
