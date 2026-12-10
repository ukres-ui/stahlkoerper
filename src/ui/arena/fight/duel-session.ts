/**
 * One running duel as a pure reducer: own repetitions, the bot's series or the live counts of a real opponent,
 * and what the screen should react to. The rules themselves live in domain/arena. Times are ms since the start.
 */
import type { BotRun } from '../../../domain/arena/bot-model';
import { botRepsBetween } from '../../../domain/arena/bot-model';
import { bravoRulesFor, judgeBravo, newBravoState, type BravoRep, type BravoState } from '../../../domain/arena/bravo';
import { createDuel, duelForfeit, duelRep, duelTick, pauseLeftMs, type DuelSide, type DuelState, type SideIndex } from '../../../domain/arena/formats';
import type { MatchFormat } from '../../../domain/arena/types';

export interface DuelSession {
  duel: DuelState;
  bravo: BravoState;
  /** Set for bot duels; a real opponent comes in through `remote` actions. */
  bot?: BotRun;
  online: boolean;
  /** Time up to which the bot's series has been fed into the duel. */
  fedMs: number;
  repTimes: number[];
  bravoTimes: number[];
  qualities: number[];
}

/** Something that just happened and deserves a sound or an animation. */
export type DuelFx = 'opp' | 'bravo' | 'oppBravo' | 'askBravo' | 'leadWon' | 'leadLost' | 'meOut' | 'oppOut' | 'end';

export type DuelAction =
  | { type: 'tick'; atMs: number }
  | { type: 'rep'; rep: BravoRep & { quality: number } }
  | { type: 'forfeit'; atMs: number }
  /** Counts as the server sees them (real opponent, or a correction of the own count). */
  | { type: 'remote'; who: 'me' | 'opp'; atMs: number; reps: number; bravo: number; out?: boolean };

export interface DuelStep {
  session: DuelSession;
  fx: DuelFx[];
}

export function newDuelSession(format: MatchFormat, bot?: BotRun, online = false): DuelSession {
  const duel = createDuel(format);
  return { duel, bravo: newBravoState(), bot, online, fedMs: 0, repTimes: [], bravoTimes: [], qualities: [] };
}

export const leader = (duel: DuelState): SideIndex | null => {
  const [a, b] = duel.sides;
  return a.score === b.score ? null : a.score > b.score ? 0 : 1;
};

const setSide = (duel: DuelState, index: SideIndex, side: DuelSide): DuelState => ({
  ...duel,
  sides: index === 0 ? [side, duel.sides[1]] : [duel.sides[0], side],
});

/** A real duel is judged by the server: locally only the clock and the marathon pauses are followed. */
function onlineTick(duel: DuelState, atMs: number): DuelState {
  if (atMs <= duel.nowMs) return duel;
  let next: DuelState = { ...duel, nowMs: atMs };
  if (duel.rules.format !== 'marathon') return next;
  for (const i of [0, 1] as const) {
    const side = next.sides[i];
    // The opponent's repetitions arrive late over the network: give them a little longer.
    const left = pauseLeftMs({ ...next, end: undefined }, i, i === 0 ? atMs : atMs - 1500);
    if (!side.out && left === 0 && atMs <= duel.rules.timeLimitMs) next = setSide(next, i, { ...side, out: true, outAtMs: atMs });
  }
  return next;
}

/** Advances the clock and lets the bot count along. */
function advance(session: DuelSession, atMs: number, fx: DuelFx[]): DuelSession {
  if (session.duel.end || atMs <= session.duel.nowMs) return session;
  if (session.online) return { ...session, duel: onlineTick(session.duel, atMs) };
  let duel = session.duel;
  if (session.bot) {
    for (const rep of botRepsBetween(session.bot, session.fedMs, atMs)) {
      const before = duel.sides[1];
      duel = duelRep(duel, 1, rep.tMs, rep.bravo);
      if (duel.sides[1].reps > before.reps) fx.push(duel.sides[1].bravo > before.bravo ? 'oppBravo' : 'opp');
    }
  }
  duel = duelTick(duel, atMs);
  return { ...session, duel, fedMs: Math.max(session.fedMs, atMs) };
}

function repeat(session: DuelSession, rep: BravoRep & { quality: number }, fx: DuelFx[]): DuelSession {
  const atMs = rep.atMs;
  const ready = advance(session, atMs, fx);
  const mine = ready.duel.sides[0];
  if (ready.duel.end || mine.out || atMs > ready.duel.rules.timeLimitMs) return ready;
  const verdict = judgeBravo(ready.bravo, rep, bravoRulesFor(ready.duel.rules.bravoCap));
  let duel: DuelState;
  const bravoTimes = [...ready.bravoTimes];
  if (ready.online) {
    // The extra only counts once the server grants it (`remote`).
    duel = setSide(ready.duel, 0, { ...mine, reps: mine.reps + 1, score: mine.score + 1, lastRepAtMs: Math.max(atMs, 0) });
    if (verdict.bravo) fx.push('askBravo');
  } else {
    duel = duelRep(ready.duel, 0, atMs, verdict.bravo);
    if (duel.sides[0].bravo > mine.bravo) {
      fx.push('bravo');
      bravoTimes.push(atMs);
    }
  }
  return {
    ...ready,
    duel,
    bravo: verdict.state,
    repTimes: [...ready.repTimes, atMs],
    bravoTimes,
    qualities: [...ready.qualities, rep.quality],
  };
}

function remote(session: DuelSession, action: Extract<DuelAction, { type: 'remote' }>, fx: DuelFx[]): DuelSession {
  const index: SideIndex = action.who === 'me' ? 0 : 1;
  const side = session.duel.sides[index];
  /** Marathon: the server has eliminated this side. */
  const eliminated = (next: DuelSide): DuelSide => (action.out && !next.out ? { ...next, out: true, outAtMs: action.atMs } : next);
  if (index === 0) {
    // The server may lag behind my own count; my display keeps the higher number and the count is sent again.
    const reps = Math.max(side.reps, action.reps);
    const bravo = Math.max(side.bravo, action.bravo);
    const bravoTimes = [...session.bravoTimes];
    if (bravo > side.bravo) {
      fx.push('bravo');
      const last = session.repTimes[session.repTimes.length - 1];
      if (last !== undefined && !bravoTimes.includes(last)) bravoTimes.push(last);
    }
    return { ...session, bravoTimes, duel: setSide(session.duel, 0, eliminated({ ...side, reps, bravo, score: reps + bravo })) };
  }
  const score = action.reps + action.bravo;
  if (action.bravo > side.bravo) fx.push('oppBravo');
  else if (action.reps > side.reps) fx.push('opp');
  const next: DuelSide = {
    ...side,
    reps: action.reps,
    bravo: action.bravo,
    score,
    // A repetition proves that the opponent is still in.
    ...(action.reps > side.reps ? { lastRepAtMs: action.atMs, out: false, outAtMs: undefined } : {}),
  };
  return { ...session, duel: setSide(session.duel, 1, eliminated(next)) };
}

export function duelReducer(session: DuelSession, action: DuelAction): DuelStep {
  const fx: DuelFx[] = [];
  let next = session;
  if (action.type === 'tick') next = advance(session, action.atMs, fx);
  else if (action.type === 'rep') next = repeat(session, action.rep, fx);
  else if (action.type === 'remote') next = remote(session, action, fx);
  else if (!session.duel.end) {
    const ready = advance(session, action.atMs, fx);
    next = { ...ready, duel: duelForfeit(ready.duel, 0, action.atMs) };
  }
  if (next === session) return { session, fx };

  const was = leader(session.duel);
  const is = leader(next.duel);
  if (was !== is && is !== null) fx.push(is === 0 ? 'leadWon' : 'leadLost');
  if (!session.duel.sides[0].out && next.duel.sides[0].out) fx.push('meOut');
  if (!session.duel.sides[1].out && next.duel.sides[1].out) fx.push('oppOut');
  if (!session.duel.end && next.duel.end) fx.push('end');
  return { session: next, fx };
}

/** Position of the heat seam: 0.5 is level, towards 1 means I lead. Eases off so big leads do not clip. */
export const seam = (me: number, opp: number) => 0.5 + 0.42 * Math.tanh((me - opp) / 5);

export const mean = (values: readonly number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined);

/** Clock as m:ss. */
export const clockText = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
