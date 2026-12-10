/** Elo rating of the arena. The server uses the same numbers. */
import type { MatchOutcome } from './types';

export const ELO_START = 1000;
export const ELO_FLOOR = 100;

/** Expected score (0..1) of `me` against `opponent`. */
export const expectedScore = (me: number, opponent: number) => 1 / (1 + 10 ** ((opponent - me) / 400));

/** Big steps while the rating is still being found: 40 in the first 10 rated duels, 28 up to duel 30, then 20. */
export const kFactor = (gamesPlayed: number) => (gamesPlayed < 10 ? 40 : gamesPlayed < 30 ? 28 : 20);

export const scoreOf = (outcome: MatchOutcome) => (outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0);

/** The level is still being found during this many rated duels. */
export const PLACEMENT_GAMES = 30;

/** Signed run after one more duel: +n wins in a row, -n losses in a row, 0 after a draw. */
export const nextRun = (run: number, outcome: MatchOutcome) => (outcome === 'win' ? Math.max(0, run) + 1 : outcome === 'loss' ? Math.min(0, run) - 1 : 0);

/**
 * While the level is being found, the third win (or loss) in a row and every one after it counts double. Without
 * this a strong newcomer could climb only about 500 points from 1000 in 30 duels, however clearly they win.
 */
export const streakFactor = (gamesPlayed: number, run: number, outcome: MatchOutcome) =>
  gamesPlayed < PLACEMENT_GAMES && ((outcome === 'win' && run >= 2) || (outcome === 'loss' && run <= -2)) ? 2 : 1;

export interface EloChange {
  elo: number;
  delta: number;
}

/** Applies a change and keeps the floor. The returned delta is what was really applied. */
export function applyDelta(elo: number, delta: number): EloChange {
  const next = Math.max(ELO_FLOOR, Math.round(elo + delta));
  return { elo: next, delta: next - elo };
}

/** New rating after one duel. `gamesPlayed` counts the rated duels before this one, `run` is the streak before it. */
export function rate(elo: number, opponentElo: number, outcome: MatchOutcome, gamesPlayed: number, run = 0): EloChange {
  const k = kFactor(gamesPlayed) * streakFactor(gamesPlayed, run, outcome);
  return applyDelta(elo, Math.round(k * (scoreOf(outcome) - expectedScore(elo, opponentElo))));
}

/** What a win, a draw and a loss would change, for the preview before a duel. */
export function ratePreview(elo: number, opponentElo: number, gamesPlayed: number, run = 0) {
  return {
    winChance: expectedScore(elo, opponentElo),
    win: rate(elo, opponentElo, 'win', gamesPlayed, run).delta,
    draw: rate(elo, opponentElo, 'draw', gamesPlayed, run).delta,
    loss: rate(elo, opponentElo, 'loss', gamesPlayed, run).delta,
  };
}
