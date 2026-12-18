/** Setting up a rated duel: format, the face-off and how to find the opponent. */
import { useState } from 'preact/hooks';
import { arenaProfile, arenaStanding, findBotOpponent } from '../../data/arena';
import { account, serverConfigured } from '../../data/account';
import { href, openHash } from '../../app/router';
import { MATCH_FORMATS, type MatchFormat } from '../../domain/arena/types';
import { arenaOnline, arenaReachable } from '../../services/arena-net';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { arenaV2 as v2 } from '../../i18n/arena.v2.de';
import { num } from '../../i18n/format';
import { AccountSheet } from '../components/AccountSheet';
import { Button } from '../components/base';
import { Icon, type IconName } from '../design/icons';
import { fightHash } from './contract';
import { ArenaTop, clack, css, strike } from './parts';

const STORE = 'stahl.arena.format';

export function lastFormat(): MatchFormat {
  const saved = localStorage.getItem(STORE) as MatchFormat | null;
  return saved && MATCH_FORMATS.includes(saved) ? saved : 'sprint';
}

/** One line symbol per format: stopwatch, running figure (keep going), finish flag. */
export const FORMAT_ICON: Record<MatchFormat, IconName> = { sprint: 'metronome', marathon: 'run', race: 'flag' };

export function FormatPicker({ value, onChange }: { value: MatchFormat; onChange: (f: MatchFormat) => void }) {
  return (
    <div class="ar-formats" role="radiogroup" aria-label={text.duel.lead}>
      {MATCH_FORMATS.map((f, i) => (
        <button
          key={f}
          type="button"
          role="radio"
          aria-checked={f === value}
          style={css({ '--i': i })}
          onClick={(e) => {
            strike(e, 0);
            localStorage.setItem(STORE, f);
            onChange(f);
          }}
        >
          <Icon name={FORMAT_ICON[f]} size={28} />
          <strong>{arenaStory.formats[f].name}</strong>
          <span>{text.duel.formatShort[f]}</span>
        </button>
      ))}
    </div>
  );
}

function FaceOff() {
  const elo = arenaStanding.value.elo;
  const nickname = arenaProfile.value.nickname;
  return (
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
        <b>{text.duel.unknown}</b>
        <em>{v2.hub.searching}</em>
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
      <Button variant="primary" block icon="search" href={fightHash({ kind: 'duel', format, opponent: 'search' })} onClick={clack}>
        {text.duel.search}
      </Button>
      <p class="voice ar-note">{online ? text.duel.searchHint : text.duel.botOnlyHint}</p>

      <p class={`ar-status${online ? ' on' : ''}`} role="status">
        <i aria-hidden="true" />
        <span>{!hasAccount ? text.duel.needAccount : !nickname ? text.duel.needName : unreachable ? text.duel.offline : online ? text.duel.ready : text.duel.botOnlyHint}</span>
        {!hasAccount && (
          <button type="button" onClick={() => setSheet(true)}>
            {text.duel.toAccount}
          </button>
        )}
        {hasAccount && !nickname && <a href={href('arena', { view: 'name' })}>{text.duel.toName}</a>}
      </p>

      <div class="grid-2">
        <Button variant="ghost" icon="target" href={href('arena', { view: 'gegner', format })} onClick={clack}>
          {text.duel.pickBot}
        </Button>
        <Button
          variant="ghost"
          icon="swap"
          onClick={() => {
            clack();
            openHash(fightHash({ kind: 'duel', format, opponent: 'bot', botId: findBotOpponent().id }));
          }}
        >
          {text.duel.randomBot}
        </Button>
      </div>

      <p class="ar-friend">
        <Icon name="lock" size={20} />
        <span>{text.duel.friend}</span>
        <em>{text.duel.later}</em>
      </p>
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
      <section class="panel ar-duelcard">
        <FaceOff />
        <p class="voice ar-note">{text.duel.lead}</p>
      </section>
      <FormatPicker value={format} onChange={setFormat} />
      <div class="ar-rule" key={format}>
        <p>{arenaStory.formats[format].rule}</p>
        <p class="ar-rule-record">
          {stats.played ? (
            <>
              <strong class="num">{text.duel.best(stats.bestScore)}</strong>
              <span class="num">{text.duel.record(stats.wins, stats.played)}</span>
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
