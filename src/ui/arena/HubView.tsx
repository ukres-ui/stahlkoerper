/** The hall of the arena: the own crest and rating, the two gates and the rack with everything else. */
import type { JSX } from 'preact';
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
import { back, href } from '../../app/router';
import { botById, BOTS } from '../../domain/arena/bots';
import { bossById, BOSSES } from '../../domain/arena/bosses';
import { RANK_STEPS } from '../../domain/arena/ranks';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { common } from '../../i18n/de';
import { num } from '../../i18n/format';
import { Icon } from '../design/icons';
import { Embers } from '../fx/Embers';
import { RankCrest, tierColor } from './Crest';
import { MinionArt } from './Minions';
import { asset, Avatar, BotChip, calm, css, strike, useRoll } from './parts';

const SEEN = 'stahl.arena.elo';

function Header() {
  const standing = arenaStanding.value;
  const rank = arenaRank.value;
  const profile = arenaProfile.value;
  const { step, progress } = rank;
  const next = progress.next;
  const [seen] = useState(() => Number(localStorage.getItem(SEEN)) || standing.elo);
  const delta = standing.elo - seen;
  const elo = useRoll(standing.elo, delta ? seen : Math.max(0, standing.elo - 180), 1100, 380);
  useEffect(() => localStorage.setItem(SEEN, String(standing.elo)), [standing.elo]);
  const title = profile.title && arenaTitles.value.includes(profile.title) ? arenaStory.titles[profile.title] : undefined;

  return (
    <section class="ar-hall">
      <div class="ar-rays" aria-hidden="true" />
      <Embers count={16} />
      <div class="ar-hall-top">
        <button type="button" class="ar-round" onClick={() => back('heute')} aria-label={common.back}>
          <Icon name="left" />
        </button>
        <h1>{text.title}</h1>
        <a class="ar-round" href={href('arena', { view: 'hilfe' })} aria-label={text.helpLabel}>
          <Icon name="help" />
        </a>
      </div>

      <a class="ar-hero" href={href('arena', { view: 'rang' })}>
        <span class="ar-crest-drop">
          <i class="ar-shock" aria-hidden="true" />
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} class="ar-chip-spark" style={css({ '--a': `${i * 36 + 12}deg`, '--d': `${70 + (i % 3) * 18}px` })} aria-hidden="true" />
          ))}
          <RankCrest tier={step.tier.key} division={step.division} size={114} shine />
        </span>
        <span class="ar-rank-name">{step.label}</span>
        <span class="ar-elo">
          <b class="num">{num(elo)}</b>
          <em>{text.hub.elo}</em>
          {delta !== 0 && <i class={`ar-delta ${delta > 0 ? 'up' : 'down'}`}>{delta > 0 ? '+' : '−'}{Math.abs(delta)}</i>}
        </span>
        {(profile.nickname || title) && (
          <span class="ar-who">
            {profile.nickname}
            {title && <em>{title}</em>}
          </span>
        )}
      </a>

      <div class="ar-climb">
        <div class="ar-heat" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
          <i style={css({ '--f': Math.max(0.035, progress.fraction) })} />
          <span class="ar-heat-tip" style={css({ '--f': Math.max(0.035, progress.fraction) })} />
        </div>
        {next && <RankCrest tier={next.tier.key} division={next.division} size={38} class="ar-climb-next" />}
        <p>
          {progress.inDanger && progress.demotesBelow !== undefined
            ? text.hub.inDanger(progress.demotesBelow)
            : standing.games === 0
              ? text.hub.firstDuel
              : next
                ? text.hub.toNext(progress.toNext, next.label)
                : text.hub.top}
        </p>
      </div>
    </section>
  );
}

/** Opponent portraits that take turns in the VS gate. */
function useShuffle(size: number, ms: number) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (calm()) return;
    const timer = setInterval(() => setI((v) => (v + 1) % size), ms);
    return () => clearInterval(timer);
  }, [size, ms]);
  return i;
}

export function VsBolt() {
  return (
    <svg class="ar-bolt" viewBox="0 0 80 180" preserveAspectRatio="none" aria-hidden="true">
      <path class="glow" d="M52 -4 L30 62 L48 66 L24 118 L40 121 L26 184" />
      <path class="core" d="M52 -4 L30 62 L48 66 L24 118 L40 121 L26 184" />
    </svg>
  );
}

function DuelGate() {
  const elo = arenaStanding.value.elo;
  const rank = arenaRank.value;
  // Faces near the own rating, so the gate shows who could be waiting.
  const [faces] = useState(() => [...BOTS].sort((a, b) => Math.abs(a.elo - elo) - Math.abs(b.elo - elo)).slice(0, 6));
  const face = faces[useShuffle(faces.length, 2300)]!;
  return (
    <a class="ar-gate ar-gate-duel" href={href('arena', { view: 'kampf' })} onClick={(e) => strike(e, 14)}>
      <span class="ar-vs" aria-hidden="true">
        <span class="ar-side me">
          <RankCrest tier={rank.step.tier.key} division={rank.step.division} size={84} />
        </span>
        <span class="ar-side foe">
          <span class="ar-face" key={face.id}>
            <Avatar src={face.avatar} name={face.name} seed={face.id} size={92} ring="#ffb27a" />
          </span>
        </span>
        <VsBolt />
        <span class="ar-vs-word">VS</span>
      </span>
      <span class="ar-gate-text">
        <strong>{text.hub.duelTitle}</strong>
        <span>{text.hub.duelSub}</span>
      </span>
      <Enter />
    </a>
  );
}

const Enter = () => (
  <span class="ar-enter" aria-hidden="true">
    <Icon name="right" size={26} />
  </span>
);

function BossGate() {
  const stages = arenaCampaign.value;
  const next = stages.find((s) => s.status === 'open')?.stage;
  const done = stages.filter((s) => s.status === 'cleared').length;
  const boss = next ? bossById(`boss${next.chapter}`)! : BOSSES[BOSSES.length - 1]!;
  return (
    <a class="ar-gate ar-gate-boss" href={href('arena', { view: 'bosse' })} onClick={(e) => strike(e, 14)}>
      <span class="ar-gate-art" aria-hidden="true">
        <img src={asset(boss.image)} alt="" />
      </span>
      {next?.minion && (
        <span class="ar-gate-minion" aria-hidden="true">
          <MinionArt kind={next.minion} size={66} />
        </span>
      )}
      <span class="ar-gate-text">
        <strong>{text.hub.bossTitle}</strong>
        <span>{next ? text.hub.bossNext(next.chapter, next.name) : text.hub.bossDone}</span>
        <span class="ar-life">
          <i style={css({ '--f': 1 - done / stages.length })} />
        </span>
        <span class="ar-life-note">{text.hub.bossProgress(done, stages.length)}</span>
      </span>
      <Enter />
    </a>
  );
}

function LeagueStrip() {
  // currentLeague() only peeks, so read the signals it depends on to stay up to date.
  void arenaLeagueRows.value;
  void appData.value.sets;
  void today.value;
  const optIn = arenaProfile.value.leagueOptIn;
  const rank = arenaRank.value;
  const table = optIn ? currentLeague() : undefined;
  const leader = table ? Math.max(1, table.entries[0]?.reps ?? 1) : 1;
  const mine = table?.me?.reps ?? 0;
  const days = table ? Math.floor(table.endsInMs / 86_400_000) : 0;
  const hours = table ? Math.floor((table.endsInMs % 86_400_000) / 3_600_000) : 0;
  return (
    <a class="ar-league-strip" href={href('arena', { view: 'liga' })} onClick={(e) => strike(e, 6)}>
      <RankCrest tier={rank.step.tier.key} size={40} />
      <span class="grow">
        <strong>{text.nav.league}</strong>
        <span>{table?.me ? text.hub.leagueLine(table.me.place, table.size) : text.hub.leagueOff}</span>
        {table && (
          <span class="ar-race">
            <i style={css({ '--f': Math.min(1, mine / leader) })} />
          </span>
        )}
      </span>
      {table && <span class="ar-ends">{text.league.endsIn(text.league.left(days, hours))}</span>}
      <Icon name="right" size={20} class="muted" />
    </a>
  );
}

const EMBLEMS: Record<'world' | 'bots' | 'history' | 'titles', JSX.Element> = {
  world: (
    <g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
      <circle cx="20" cy="20" r="13" />
      <ellipse cx="20" cy="20" rx="5.500" ry="13" />
      <path d="M8 15 H32 M8 25 H32" />
    </g>
  ),
  bots: (
    <g fill="currentColor">
      <path d="M10 15 q0-7 7-7 h6 q7 0 7 7 v8 q0 9-10 9 t-10-9 Z" opacity="0.35" />
      <path d="M13 17 h6 v4 h-6 Z M21 17 h6 v4 h-6 Z M15 26 h10 v3 H15 Z" />
      <rect x="18.500" y="3" width="3" height="6" rx="1.5" />
    </g>
  ),
  history: (
    <g fill="currentColor">
      <path d="M10 7 h17 q4 0 4 4 v1 H14 v19 q0 3-3 3 t-3-3 V11 q0-4 2-4 Z" opacity="0.35" />
      <path d="M14 12 h17 v19 q0 3-3 3 H11 q3 0 3-3 Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
      <path d="M18 19 h9 M18 25 h9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
    </g>
  ),
  titles: (
    <g fill="currentColor">
      <rect x="8" y="6" width="24" height="3.5" rx="1.7" />
      <path d="M11 10 H29 V34 L20 28 L11 34 Z" opacity="0.35" />
      <path d="M20 13 l2.200 4.500 5 .7-3.600 3.500.9 5-4.500-2.400-4.500 2.400.9-5-3.600-3.500 5-.7 Z" />
    </g>
  ),
};

function Rack() {
  const titles = arenaTitles.value.length;
  const games = arenaMatches.value.length;
  const items = [
    { view: 'welt', label: text.hub.world, art: EMBLEMS.world, count: undefined },
    { view: 'gegner', label: text.hub.bots, art: EMBLEMS.bots, count: BOTS.length },
    { view: 'verlauf', label: text.hub.history, art: EMBLEMS.history, count: games || undefined },
    { view: 'titel', label: text.hub.titles, art: EMBLEMS.titles, count: titles || undefined },
  ] as const;
  return (
    <nav class="ar-rack" aria-label={text.title}>
      {items.map((it, i) => (
        <a key={it.view} href={href('arena', { view: it.view })} style={css({ '--i': i })} onClick={(e) => strike(e, 8)}>
          <span class="ar-coin">
            <svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">
              {it.art}
            </svg>
            {it.count !== undefined && <b class="num">{it.count}</b>}
          </span>
          <span>{it.label}</span>
        </a>
      ))}
    </nav>
  );
}

function LastDuel() {
  const last = arenaMatches.value[arenaMatches.value.length - 1];
  if (!last) return null;
  const point = arenaStanding.value.history.find((p) => p.matchId === last.id);
  const bot = last.opponent.kind === 'bot' ? botById(last.opponent.id) : undefined;
  const { outcome, me, opponent } = last.result;
  return (
    <a class={`ar-last ${outcome}`} href={href('arena', { view: 'verlauf' })}>
      <Avatar src={bot?.avatar} name={last.opponent.name} seed={last.opponent.id} size={46} />
      <span class="grow">
        <span class="ar-last-label">{text.hub.lastDuel(text.history[outcome])}</span>
        <strong>
          {last.opponent.name}
          {bot && <BotChip />}
        </strong>
      </span>
      <span class="ar-score num">
        <b>
          {me.score}:{opponent.score}
        </b>
        {point && <em>{point.delta >= 0 ? '+' : '−'}{Math.abs(point.delta)}</em>}
      </span>
    </a>
  );
}

export function HubView() {
  // Keeps the stored rows watched, the gates read computed values from them.
  void arenaCampaignRows.value;
  const tier = RANK_STEPS[arenaStanding.value.step]!.tier.key;
  return (
    <div class="ar-hub" style={css({ '--metal': tierColor(tier) })}>
      <Header />
      <div class="ar-gates">
        <DuelGate />
        <BossGate />
      </div>
      <LeagueStrip />
      <Rack />
      <LastDuel />
    </div>
  );
}
