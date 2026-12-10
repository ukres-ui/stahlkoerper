/** Setting up a rated duel: format, the face-off and how to find the opponent. */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { arenaProfile, arenaRank, arenaStanding, findBotOpponent } from '../../data/arena';
import { account, serverConfigured } from '../../data/account';
import { href, openHash } from '../../app/router';
import { BOTS } from '../../domain/arena/bots';
import { MATCH_FORMATS, type MatchFormat } from '../../domain/arena/types';
import { arenaOnline, arenaReachable } from '../../services/arena-net';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { num } from '../../i18n/format';
import { AccountSheet } from '../components/AccountSheet';
import { Icon } from '../design/icons';
import { fightHash } from './contract';
import { RankCrest } from './Crest';
import { VsBolt } from './HubView';
import { ArenaTop, Avatar, calm, css, strike } from './parts';

const STORE = 'stahl.arena.format';

export function lastFormat(): MatchFormat {
  const saved = localStorage.getItem(STORE) as MatchFormat | null;
  return saved && MATCH_FORMATS.includes(saved) ? saved : 'sprint';
}

export const FORMAT_ART: Record<MatchFormat, JSX.Element> = {
  // Stopwatch with speed lines.
  sprint: (
    <g fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="28" cy="27" r="15" />
      <path d="M28 18 v9 l6 4 M23 6 h10 M28 6 v6 M40 14 l3-3" />
      <path d="M2 21 h7 M1 28 h8 M3 35 h7" />
    </g>
  ),
  // A heartbeat that keeps going.
  marathon: (
    <g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="M2 26 h9 l4-13 8 24 6-18 4 7 h13" />
      <path d="M31 8 c6-4 14-1 14 6" opacity="0.5" />
    </g>
  ),
  // The finish flag.
  race: (
    <g>
      <path d="M10 5 v38" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" fill="none" />
      <path d="M12 8 C20 4 26 14 42 9 V28 C28 33 21 22 12 27 Z" fill="currentColor" opacity="0.28" />
      <path d="M12 8 C20 4 26 14 42 9 V28 C28 33 21 22 12 27 Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" />
      <path d="M12 17 C18 14 21 17 27 18 V9 M27 18 V27 M27 18 C32 21 37 20 42 18" fill="none" stroke="currentColor" stroke-width="2.6" />
    </g>
  ),
};

export function FormatPicker({ value, onChange }: { value: MatchFormat; onChange: (f: MatchFormat) => void }) {
  return (
    <div class="ar-formats" role="radiogroup">
      {MATCH_FORMATS.map((f, i) => (
        <button
          key={f}
          type="button"
          role="radio"
          aria-checked={f === value}
          style={css({ '--i': i })}
          onClick={(e) => {
            strike(e, 6);
            localStorage.setItem(STORE, f);
            onChange(f);
          }}
        >
          <svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">
            {FORMAT_ART[f]}
          </svg>
          <strong>{arenaStory.formats[f].name}</strong>
          <span>{text.duel.formatShort[f]}</span>
        </button>
      ))}
    </div>
  );
}

function FaceOff() {
  const elo = arenaStanding.value.elo;
  const rank = arenaRank.value;
  const nickname = arenaProfile.value.nickname;
  const [faces] = useState(() => [...BOTS].sort((a, b) => Math.abs(a.elo - elo) - Math.abs(b.elo - elo)).slice(0, 8));
  const [i, setI] = useState(0);
  useEffect(() => {
    if (calm()) return;
    const timer = setInterval(() => setI((v) => (v + 1) % faces.length), 700);
    return () => clearInterval(timer);
  }, [faces.length]);
  const face = faces[i]!;
  return (
    <div class="ar-faceoff" aria-hidden="true">
      <span class="ar-vs">
        <span class="ar-side me" />
        <span class="ar-side foe" />
        <VsBolt />
      </span>
      <span class="ar-fo me">
        <RankCrest tier={rank.step.tier.key} division={rank.step.division} size={78} />
        <strong>{nickname || text.duel.you}</strong>
        <em class="num">{num(elo)}</em>
      </span>
      <span class="ar-vs-word">VS</span>
      <span class="ar-fo foe">
        <span class="ar-unknown">
          <Avatar src={face.avatar} name={face.name} seed={face.id} size={84} ring="#ffb27a" />
          <b>?</b>
        </span>
        <strong>{text.duel.unknown}</strong>
        <em>???</em>
      </span>
    </div>
  );
}

function Opponents({ format }: { format: MatchFormat }) {
  const [sheet, setSheet] = useState(false);
  const online = arenaOnline();
  const hasAccount = !!account.value;
  const nickname = arenaProfile.value.nickname;
  const unreachable = arenaReachable.value === false || !serverConfigured() || navigator.onLine === false;
  return (
    <div class="ar-actions">
      <a class="ar-go" href={fightHash({ kind: 'duel', format, opponent: 'search' })} onClick={(e) => strike(e, 22)}>
        <span class="ar-radar" aria-hidden="true">
          <i />
          <i />
          <Icon name="search" size={26} />
        </span>
        <span>
          <strong>{text.duel.search}</strong>
          <small>{online ? text.duel.searchHint : text.duel.botOnlyHint}</small>
        </span>
      </a>

      <p class={`ar-status${online ? ' on' : ''}`} role="status">
        <i aria-hidden="true" />
        <span>
          {!hasAccount ? text.duel.needAccount : !nickname ? text.duel.needName : unreachable ? text.duel.offline : online ? text.duel.ready : text.duel.botOnlyHint}
        </span>
        {!hasAccount && (
          <button type="button" onClick={() => setSheet(true)}>
            {text.duel.toAccount}
          </button>
        )}
        {hasAccount && !nickname && <a href={href('arena', { view: 'name' })}>{text.duel.toName}</a>}
      </p>

      <div class="grid-2">
        <a class="ar-alt" href={href('arena', { view: 'gegner', format })} onClick={(e) => strike(e, 8)}>
          <Icon name="target" />
          {text.duel.pickBot}
        </a>
        <button
          type="button"
          class="ar-alt"
          onClick={(e) => {
            strike(e, 14);
            openHash(fightHash({ kind: 'duel', format, opponent: 'bot', botId: findBotOpponent().id }));
          }}
        >
          <Icon name="swap" />
          {text.duel.randomBot}
        </button>
      </div>

      <button type="button" class="ar-friend" disabled>
        <Icon name="lock" size={20} />
        <span>{text.duel.friend}</span>
        <em>{text.duel.later}</em>
      </button>
      <p class="ar-fine">
        <Icon name="shield" size={18} />
        {text.duel.fair}
      </p>
      {sheet && <AccountSheet initialMode="create" onClose={() => setSheet(false)} />}
    </div>
  );
}

export function DuelView() {
  const [format, setFormat] = useState(lastFormat);
  const stats = arenaStanding.value.stats.byFormat[format];
  return (
    <>
      <ArenaTop title={text.nav.duel} />
      <FaceOff />
      <p class="ar-lead">{text.duel.lead}</p>
      <FormatPicker value={format} onChange={setFormat} />
      <div class="ar-rule" key={format}>
        <p>{arenaStory.formats[format].rule}</p>
        <p class="ar-rule-record">
          {stats.played ? (
            <>
              <strong>{text.duel.best(stats.bestScore)}</strong>
              <span>{text.duel.record(stats.wins, stats.played)}</span>
            </>
          ) : (
            <span>{text.duel.noRecord}</span>
          )}
        </p>
      </div>
      <Opponents format={format} />
    </>
  );
}
