/**
 * World ranking (Version 2 "Tinte"): real people only. Own place on top, the first three set apart, the rest as quiet
 * lines, the own line marked. "Diese Woche" appears only when the server already has the week table of the own league.
 * Everything that can go wrong on the way has its own calm screen.
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { href } from '../../app/router';
import { arenaProfile } from '../../data/arena';
import type { LeagueBoard, WorldRanking } from '../../services/arena-net';
import { arenaUi as text } from '../../i18n/arena.de';
import { arenaV2 as v2 } from '../../i18n/arena.v2.de';
import { num } from '../../i18n/format';
import { AccountSheet } from '../components/AccountSheet';
import { Button, Segmented } from '../components/base';
import { Icon } from '../design/icons';
import { RankCrest } from './Crest';
import { ArenaTop, css, Hollow } from './parts';
import { BoardRow, useWeekBoard, useWorld, worldLine, type BoardLine } from './world';

type Period = 'all' | 'week';

/** The own place as one calm number, before any list. */
function MyPlace({ board }: { board: WorldRanking }) {
  const mine = board.entries.find((e) => e.me) ?? board.me;
  if (!mine) return null;
  return (
    <section class="panel ar-myplace">
      <b class="display num">{num(mine.place)}</b>
      <span class="grow">
        <strong>{v2.world.yourPlace}</strong>
        <span>{v2.world.ofTotal(board.total)}</span>
      </span>
      <span class="ar-myplace-rank">
        <RankCrest tier={mine.rank} size={40} />
        <em class="num">{num(mine.elo)}</em>
      </span>
    </section>
  );
}

/** The first three set apart in a calm block, then everybody else as plain lines. */
function Lines({ lines, own }: { lines: BoardLine[]; own?: BoardLine }) {
  const first = lines.slice(0, 3);
  const rest = lines.slice(3);
  return (
    <>
      <ol class="ar-board podium" aria-label={v2.world.topThree}>
        {first.map((l, i) => (
          <BoardRow key={l.id} line={l} index={i} podium />
        ))}
      </ol>
      {rest.length > 0 && (
        <ol class="ar-board">
          {rest.map((l, i) => (
            <BoardRow key={l.id} line={l} index={i + 3} />
          ))}
        </ol>
      )}
      {own && (
        <>
          <div class="ar-gap" aria-hidden="true" />
          <ol class="ar-board">
            <BoardRow line={own} />
          </ol>
        </>
      )}
    </>
  );
}

function Everyone({ board }: { board: WorldRanking }) {
  const listed = board.entries.some((e) => e.me);
  // Outside the best 100 the own place still shows, below the list.
  const own: BoardLine | undefined =
    !listed && board.me ? { id: 'me', place: board.me.place, name: arenaProfile.value.nickname, tier: board.me.rank, value: num(board.me.elo), me: true } : undefined;
  return <Lines lines={board.entries.map(worldLine)} own={own} />;
}

function ThisWeek({ week }: { week: LeagueBoard }) {
  const lines: BoardLine[] = week.entries.map((e) => ({ id: e.id, place: e.place, name: e.nickname, value: num(e.pushups), me: e.me }));
  return (
    <>
      <p class="voice ar-lead">{v2.world.weekNote}</p>
      <Lines lines={lines} own={week.me && !week.entries.some((e) => e.me) ? { id: 'me', place: week.me.place, name: arenaProfile.value.nickname, value: num(week.me.pushups), me: true } : undefined} />
    </>
  );
}

function Board({ board }: { board: WorldRanking }) {
  const profile = arenaProfile.value;
  const week = useWeekBoard(profile.leagueOptIn);
  const [period, setPeriod] = useState<Period>('all');
  const named = !!profile.nickname;
  const shown = week ? period : 'all';
  return (
    <>
      <MyPlace board={board} />
      {week && (
        <Segmented
          label={v2.world.period}
          value={shown}
          onChange={setPeriod}
          options={[
            { value: 'all', label: v2.world.periodAll },
            { value: 'week', label: v2.world.periodWeek },
          ]}
        />
      )}
      {shown === 'week' && week ? <ThisWeek week={week} /> : <Everyone board={board} />}
      {!named ? (
        <a class="ar-hint" href={href('arena', { view: 'name' })}>
          <Icon name="edit" size={18} />
          {text.world.noName}
        </a>
      ) : (
        !board.me && <p class="ar-hint">{text.world.notRanked}</p>
      )}
      <p class="ar-fine">{text.world.note}</p>
    </>
  );
}

export function WorldView() {
  const { state, retry } = useWorld();
  const [creating, setCreating] = useState(false);

  const calmScreen = (title: string, body: string, action?: ComponentChildren) => (
    <Hollow art={<Icon name="podium" size={44} />} title={title} action={action}>
      {body}
    </Hollow>
  );

  return (
    <>
      <ArenaTop title={text.nav.world} />
      <p class="voice ar-lead">{text.world.lead}</p>
      {state.kind === 'loading' && (
        <div class="ar-loading" role="status" aria-label={text.world.loading}>
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} style={css({ '--i': i })} />
          ))}
        </div>
      )}
      {state.kind === 'noAccount' &&
        calmScreen(
          text.world.noAccountTitle,
          text.world.noAccount,
          <Button variant="primary" onClick={() => setCreating(true)}>
            {text.duel.toAccount}
          </Button>,
        )}
      {state.kind === 'offline' &&
        calmScreen(
          text.world.offlineTitle,
          text.world.offline,
          <Button icon="repeat" variant="ghost" onClick={retry}>
            {text.world.retry}
          </Button>,
        )}
      {state.kind === 'error' &&
        calmScreen(
          text.world.errorTitle,
          text.world.error,
          <Button icon="repeat" variant="ghost" onClick={retry}>
            {text.world.retry}
          </Button>,
        )}
      {state.kind === 'ok' && (state.board.entries.length ? <Board board={state.board} /> : calmScreen(text.world.emptyTitle, text.world.empty))}
      {creating && <AccountSheet initialMode="create" onClose={() => setCreating(false)} />}
    </>
  );
}
