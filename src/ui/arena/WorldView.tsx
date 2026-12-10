/** World ranking: real people only. Everything that can go wrong on the way has its own calm screen. */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { href } from '../../app/router';
import { account } from '../../data/account';
import { arenaProfile } from '../../data/arena';
import { fetchWorldRanking, type WorldEntry, type WorldRanking } from '../../services/arena-net';
import { arenaUi as text } from '../../i18n/arena.de';
import { num } from '../../i18n/format';
import { Button } from '../components/base';
import { AccountSheet } from '../components/AccountSheet';
import { RankCrest } from './Crest';
import { ArenaTop, Avatar, css, Hollow } from './parts';

type State = { kind: 'loading' | 'noAccount' | 'offline' | 'error' } | { kind: 'ok'; board: WorldRanking };

function useWorld() {
  const id = account.value?.id;
  const [round, setRound] = useState(0);
  const [state, setState] = useState<State>({ kind: id ? 'loading' : 'noAccount' });
  useEffect(() => {
    if (!id) return setState({ kind: 'noAccount' });
    let live = true;
    setState({ kind: 'loading' });
    void fetchWorldRanking().then((answer) => {
      if (!live) return;
      if (answer.ok) setState({ kind: 'ok', board: answer });
      else setState({ kind: answer.reason === 'offline' ? 'offline' : answer.reason === 'no-account' ? 'noAccount' : 'error' });
    });
    return () => {
      live = false;
    };
  }, [id, round]);
  return { state, retry: () => setRound((r) => r + 1) };
}

/** A globe from code for the screens without a list. */
export function Globe() {
  return (
    <svg class="ar-globe" viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">
      <circle class="orbit" cx="60" cy="60" r="55" />
      <circle class="ball" cx="60" cy="60" r="40" />
      <g class="lines">
        <ellipse class="spin" cx="60" cy="60" rx="18" ry="40" />
        <ellipse class="spin late" cx="60" cy="60" rx="18" ry="40" />
        <path d="M22 46 H98 M22 74 H98 M20 60 H100" />
      </g>
    </svg>
  );
}

function Podium({ entries }: { entries: WorldEntry[] }) {
  // Second, first, third: the winner stands in the middle.
  const order = [entries[1], entries[0], entries[2]];
  return (
    <ol class="ar-podium">
      {order.map((e, i) =>
        e ? (
          <li key={e.id} class={`p${e.place}${e.me ? ' me' : ''}`} style={css({ '--i': [1, 2, 0][i]! })}>
            <Avatar name={e.nickname} seed={e.id} size={e.place === 1 ? 76 : 60} ring="var(--medal)" />
            <strong>{e.nickname}</strong>
            <span class="num">{num(e.elo)}</span>
            <b>{e.place}</b>
          </li>
        ) : (
          <li key={`gap${i}`} class="gap" />
        ),
      )}
    </ol>
  );
}

function Board({ board }: { board: WorldRanking }) {
  const { entries, me, total } = board;
  const named = !!arenaProfile.value.nickname;
  const listed = entries.some((e) => e.me);
  return (
    <>
      <p class="ar-count small muted">{text.world.total(total)}</p>
      <Podium entries={entries.slice(0, 3)} />
      {entries.length > 3 && (
        <ol class="ar-ranks">
          {entries.slice(3).map((e, i) => (
            <li key={e.id} class={e.me ? 'me' : ''} style={css({ '--i': Math.min(i, 12) })}>
              <b class="num">{e.place}</b>
              <RankCrest tier={e.rank} size={34} />
              <span class="grow ellipsis">{e.nickname}</span>
              <strong class="num">{num(e.elo)}</strong>
            </li>
          ))}
        </ol>
      )}
      {me && !listed && (
        <p class="ar-own num">
          <RankCrest tier={me.rank} size={34} />
          <span class="grow">{text.world.yourPlace(me.place)}</span>
          <strong>{num(me.elo)}</strong>
        </p>
      )}
      {!named ? (
        <a class="ar-hint" href={href('arena', { view: 'name' })}>
          {text.world.noName}
        </a>
      ) : (
        !me && <p class="ar-hint">{text.world.notRanked}</p>
      )}
      <p class="ar-fine">{text.world.note}</p>
    </>
  );
}

export function WorldView() {
  const { state, retry } = useWorld();
  const [creating, setCreating] = useState(false);

  const calmScreen = (title: string, body: string, action?: ComponentChildren) => (
    <Hollow art={<Globe />} title={title} action={action}>
      {body}
    </Hollow>
  );

  return (
    <>
      <ArenaTop title={text.nav.world} />
      <p class="ar-lead">{text.world.lead}</p>
      {state.kind === 'loading' && (
        <div class="ar-loading" role="status">
          <Globe />
          <p>{text.world.loading}</p>
          {[0, 1, 2, 3].map((i) => (
            <i key={i} style={css({ '--i': i })} />
          ))}
        </div>
      )}
      {state.kind === 'noAccount' && calmScreen(text.world.noAccountTitle, text.world.noAccount, <Button variant="primary" onClick={() => setCreating(true)}>{text.duel.toAccount}</Button>)}
      {state.kind === 'offline' && calmScreen(text.world.offlineTitle, text.world.offline, <Button icon="repeat" onClick={retry}>{text.world.retry}</Button>)}
      {state.kind === 'error' && calmScreen(text.world.errorTitle, text.world.error, <Button icon="repeat" onClick={retry}>{text.world.retry}</Button>)}
      {state.kind === 'ok' && (state.board.entries.length ? <Board board={state.board} /> : calmScreen(text.world.emptyTitle, text.world.empty))}
      {creating && <AccountSheet initialMode="create" onClose={() => setCreating(false)} />}
    </>
  );
}
