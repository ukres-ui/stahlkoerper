/**
 * The three duel formats as one small state machine for two participants. Pure and immutable: feed repetitions
 * and clock ticks in time order (milliseconds since the start signal), read the state.
 *
 * Sprint: 60 s, the higher score wins, the clock keeps running during pauses.
 * Marathon: whoever makes no repetition for longer than the allowed pause is out; the score at that moment counts.
 * Race: first to 25 wins, pauses are free, with a time limit.
 */
import type { MatchEndReason, MatchFormat, MatchOutcome, MatchResult, MatchSide } from './types';

export interface FormatRules {
  format: MatchFormat;
  /** Sprint: length of the duel. Race and marathon: latest end. */
  timeLimitMs: number;
  /** Race: score to reach. */
  target?: number;
  /** Marathon: longest allowed gap between two repetitions. */
  maxPauseMs?: number;
  /** Marathon: time allowed until the first repetition. */
  startGraceMs?: number;
  /** Marathon: score at which the duel ends at once (nobody has to go on forever). */
  scoreCap?: number;
  /** Most Bravo extras one side can earn in this format. */
  bravoCap: number;
}

export const FORMAT_RULES: Record<MatchFormat, FormatRules> = {
  sprint: { format: 'sprint', timeLimitMs: 60_000, bravoCap: 4 },
  marathon: { format: 'marathon', timeLimitMs: 600_000, maxPauseMs: 6000, startGraceMs: 10_000, scoreCap: 150, bravoCap: 6 },
  race: { format: 'race', timeLimitMs: 240_000, target: 25, bravoCap: 3 },
};

export type SideIndex = 0 | 1;

export interface DuelSide {
  /** Real repetitions. */
  reps: number;
  /** Bravo extras. */
  bravo: number;
  /** reps + bravo: what decides. */
  score: number;
  /** Time of the last repetition, undefined before the first. */
  lastRepAtMs?: number;
  /** Marathon: eliminated. */
  out: boolean;
  outAtMs?: number;
  /** Race: target reached. */
  finishedAtMs?: number;
}

export interface DuelEnd {
  reason: MatchEndReason;
  /** null is a draw. */
  winner: SideIndex | null;
  atMs: number;
}

export interface DuelState {
  rules: FormatRules;
  /** Latest time the state knows about. */
  nowMs: number;
  sides: readonly [DuelSide, DuelSide];
  end?: DuelEnd;
}

const freshSide = (): DuelSide => ({ reps: 0, bravo: 0, score: 0, out: false });

export function createDuel(format: MatchFormat, overrides: Partial<FormatRules> = {}): DuelState {
  return { rules: { ...FORMAT_RULES[format], ...overrides, format }, nowMs: 0, sides: [freshSide(), freshSide()] };
}

export const isOver = (state: DuelState) => state.end !== undefined;

const higher = (sides: readonly [DuelSide, DuelSide]): SideIndex | null =>
  sides[0].score === sides[1].score ? null : sides[0].score > sides[1].score ? 0 : 1;

const withSide = (state: DuelState, index: SideIndex, side: DuelSide): DuelState => ({
  ...state,
  sides: index === 0 ? [side, state.sides[1]] : [state.sides[0], side],
});

/** Marathon: the moment at which a side is out unless another repetition comes. */
function deadline(rules: FormatRules, side: DuelSide): number {
  const pause = rules.maxPauseMs ?? Infinity;
  return side.lastRepAtMs === undefined ? (rules.startGraceMs ?? pause) : side.lastRepAtMs + pause;
}

/** Decides a marathon as far as it is decided: both out, or the one still in is already ahead. */
function marathonEnd(state: DuelState, atMs: number): DuelEnd | undefined {
  const [a, b] = state.sides;
  if (a.out && b.out) return { reason: 'out', winner: higher(state.sides), atMs };
  if (a.out && b.score > a.score) return { reason: 'out', winner: 1, atMs };
  if (b.out && a.score > b.score) return { reason: 'out', winner: 0, atMs };
  return undefined;
}

const timeUp = (state: DuelState): DuelState => {
  const atMs = state.rules.timeLimitMs;
  return { ...state, nowMs: atMs, end: { reason: 'time', winner: higher(state.sides), atMs } };
};

/** `bell`: whether reaching the time limit exactly ends the duel. Not so while a repetition of that moment is booked. */
function advance(state: DuelState, tMs: number, bell: boolean): DuelState {
  if (state.end || tMs <= state.nowMs) return state;
  const { rules } = state;
  const t = Math.min(tMs, rules.timeLimitMs);
  let next: DuelState = { ...state, nowMs: tMs };

  if (rules.format === 'marathon') {
    // Earlier elimination first: the other side may already have won by then.
    const order = ([0, 1] as const).filter((i) => !state.sides[i].out).sort((x, y) => deadline(rules, state.sides[x]) - deadline(rules, state.sides[y]));
    for (const i of order) {
      const side = next.sides[i];
      const at = deadline(rules, side);
      // Being exactly on the limit is still in time.
      if (at >= t) continue;
      next = withSide(next, i, { ...side, out: true, outAtMs: at });
      const end = marathonEnd(next, at);
      if (end) return { ...next, nowMs: at, end };
    }
  }
  if (tMs > rules.timeLimitMs || (bell && tMs === rules.timeLimitMs)) return timeUp(next);
  return next;
}

/** Moves the clock to `tMs` and applies everything that happens on the way (eliminations, time limit). */
export const duelTick = (state: DuelState, tMs: number): DuelState => advance(state, tMs, true);

/** One counted repetition of a side. `bravo` adds the extra repetition (the caller applies the Bravo rule). */
export function duelRep(state: DuelState, index: SideIndex, tMs: number, bravo = false): DuelState {
  // A repetition right on the bell still counts, so the bell rings after it.
  let next = advance(state, tMs, false);
  if (next.end) return next;
  const { rules } = next;
  const before = next.sides[index];
  if (before.out) return next;
  const extra = bravo && before.bravo < rules.bravoCap ? 1 : 0;
  const t = Math.max(tMs, next.nowMs);
  const side: DuelSide = { ...before, reps: before.reps + 1, bravo: before.bravo + extra, score: before.score + 1 + extra, lastRepAtMs: t };
  if (rules.format === 'race' && rules.target !== undefined && side.score >= rules.target) side.finishedAtMs = t;
  next = withSide({ ...next, nowMs: t }, index, side);

  if (side.finishedAtMs !== undefined) return { ...next, end: { reason: 'target', winner: index, atMs: t } };
  if (rules.format === 'marathon') {
    if (rules.scoreCap !== undefined && side.score >= rules.scoreCap) return { ...next, end: { reason: 'cap', winner: higher(next.sides), atMs: t } };
    const end = marathonEnd(next, t);
    if (end) return { ...next, end };
  }
  return t >= rules.timeLimitMs ? timeUp(next) : next;
}

/** A side gives up or leaves: the other one wins. */
export function duelForfeit(state: DuelState, index: SideIndex, tMs: number): DuelState {
  const next = duelTick(state, tMs);
  if (next.end) return next;
  return { ...next, end: { reason: 'forfeit', winner: index === 0 ? 1 : 0, atMs: Math.max(tMs, next.nowMs) } };
}

/** Time left on the main clock. */
export const timeLeftMs = (state: DuelState, tMs: number) => Math.max(0, state.rules.timeLimitMs - (state.end ? state.end.atMs : tMs));

/** Marathon: how long a side may still wait before it is out. Undefined in the other formats or when already out. */
export function pauseLeftMs(state: DuelState, index: SideIndex, tMs: number): number | undefined {
  const side = state.sides[index];
  if (state.rules.format !== 'marathon' || side.out || state.end) return undefined;
  return Math.max(0, deadline(state.rules, side) - tMs);
}

/** Marathon: the score a side that is still in must pass to win at once (the other one is out). */
export function scoreToBeat(state: DuelState, index: SideIndex): number | undefined {
  const other = state.sides[index === 0 ? 1 : 0];
  return state.rules.format === 'marathon' && other.out ? other.score : undefined;
}

const toSide = (side: DuelSide): MatchSide => ({
  reps: side.reps,
  bravo: side.bravo,
  score: side.score,
  ...(side.outAtMs !== undefined ? { outAtMs: side.outAtMs } : {}),
  ...(side.finishedAtMs !== undefined ? { finishedAtMs: side.finishedAtMs } : {}),
});

/** The finished duel from the view of one side, ready to be stored. Undefined while the duel is running. */
export function duelResult(state: DuelState, me: SideIndex): MatchResult | undefined {
  if (!state.end) return undefined;
  const { winner, reason, atMs } = state.end;
  const outcome: MatchOutcome = winner === null ? 'draw' : winner === me ? 'win' : 'loss';
  return {
    format: state.rules.format,
    durationMs: Math.round(atMs),
    me: toSide(state.sides[me]),
    opponent: toSide(state.sides[me === 0 ? 1 : 0]),
    outcome,
    endReason: reason,
  };
}
