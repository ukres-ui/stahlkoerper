/**
 * The world ranking as data (one hook) and as rows (one component), shared by the hall and the ranking page.
 * Only the nickname, the rank and the rating of a player ever reach the screen, as before.
 */
import { useEffect, useState } from 'preact/hooks';
import { account } from '../../data/account';
import { fetchLeague, fetchWorldRanking, type LeagueBoard, type WorldEntry, type WorldRanking } from '../../services/arena-net';
import { arenaV2 as v2 } from '../../i18n/arena.v2.de';
import { num } from '../../i18n/format';
import { RankCrest } from './Crest';
import { css } from './parts';

export type WorldState = { kind: 'loading' | 'noAccount' | 'offline' | 'error' } | { kind: 'ok'; board: WorldRanking };

export function useWorld() {
  const id = account.value?.id;
  const [round, setRound] = useState(0);
  const [state, setState] = useState<WorldState>({ kind: id ? 'loading' : 'noAccount' });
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

/** The table of this week in the own league, only when the player takes part and the server has it. */
export function useWeekBoard(on: boolean) {
  const id = account.value?.id;
  const [board, setBoard] = useState<LeagueBoard>();
  useEffect(() => {
    if (!id || !on) return setBoard(undefined);
    let live = true;
    void fetchLeague('current').then((answer) => live && setBoard(answer.ok && answer.participating && answer.entries.length ? answer : undefined));
    return () => {
      live = false;
    };
  }, [id, on]);
  return board;
}

export interface BoardLine {
  id: string;
  place: number;
  name: string;
  /** Rank of the player; tables without a rank (the week table) leave it out. */
  tier?: WorldEntry['rank'];
  /** The number at the right edge. */
  value: string;
  me: boolean;
}

export const worldLine = (e: Pick<WorldEntry, 'id' | 'place' | 'nickname' | 'rank' | 'elo' | 'me'>): BoardLine => ({
  id: e.id,
  place: e.place,
  name: e.nickname,
  tier: e.rank,
  value: num(e.elo),
  me: e.me,
});

/** The few lines of the hall: the best three, then the own place (after a gap when it is further down). */
export function topAndMe(board: WorldRanking, nickname: string, count = 3): (BoardLine | 'gap')[] {
  const top = board.entries.slice(0, count).map(worldLine);
  const listed = board.entries.find((e) => e.me);
  if (listed && listed.place <= count) return top;
  const me: BoardLine | undefined = listed
    ? worldLine(listed)
    : board.me
      ? { id: 'me', place: board.me.place, name: nickname, tier: board.me.rank, value: num(board.me.elo), me: true }
      : undefined;
  if (!me) return top;
  return [...top, ...(me.place > count + 1 ? (['gap'] as const) : []), me];
}

/** One line of a ranking: place in thin digits, rank sign, nickname, number. The own line is marked, the first three sit calmer apart. */
export function BoardRow({ line, index = 0, podium }: { line: BoardLine; index?: number; podium?: boolean }) {
  return (
    <li class={`ar-pos${line.me ? ' me' : ''}${podium ? ' top' : ''}`} style={css({ '--i': Math.min(index, 12) })} aria-current={line.me ? 'true' : undefined}>
      <b class="ar-place num">{line.place}</b>
      {line.tier && <RankCrest tier={line.tier} size={podium ? 34 : 28} />}
      <span class="grow ar-pos-name">
        <span class="ellipsis">{line.name}</span>
        {line.me && <em>{v2.you}</em>}
      </span>
      <strong class="num">{line.value}</strong>
    </li>
  );
}
