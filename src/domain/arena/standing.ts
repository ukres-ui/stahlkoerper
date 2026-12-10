/**
 * Elo, rank and statistics are never trusted as stored numbers: they are replayed from the list of matches, in
 * time order. Two devices that merge their matches therefore always arrive at the same rating.
 * Bot duels are computed here; online duels carry the change the server decided (`serverDelta`).
 */
import { ELO_START, applyDelta, nextRun, rate } from './elo';
import { stepForElo, updateRank } from './ranks';
import type { MatchFormat, MatchOutcome, MatchRecord } from './types';

export const START_STEP = stepForElo(ELO_START);

export interface EloPoint {
  matchId: string;
  at: number;
  /** Rating after the match. */
  elo: number;
  delta: number;
  /** Rank step after the match. */
  step: number;
  outcome: MatchOutcome;
  format: MatchFormat;
  opponentElo: number;
}

export interface FormatStats {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  /** Best own score in this format. */
  bestScore: number;
}

export interface ArenaStats {
  /** All stored matches, rated or not. */
  played: number;
  wins: number;
  draws: number;
  losses: number;
  /** 0..1, 0 without matches. */
  winRate: number;
  /** Wins in a row right now, and the longest run ever. */
  streak: number;
  bestStreak: number;
  /** Real repetitions and Bravo extras in all matches. */
  reps: number;
  bravo: number;
  vsBots: number;
  vsHumans: number;
  byFormat: Record<MatchFormat, FormatStats>;
  /** Fastest won race in milliseconds. */
  fastestRaceMs?: number;
}

export interface ArenaStanding {
  elo: number;
  step: number;
  peakElo: number;
  peakStep: number;
  /** Rated matches played (decides the K factor). */
  games: number;
  /** Rated wins (positive) or losses (negative) in a row right now: for `rate` and `botChoices`. */
  run: number;
  /** One point per rated match, oldest first, for the Elo chart. */
  history: EloPoint[];
  stats: ArenaStats;
}

/** The order of the replay: by end time, ties by id so every device sorts the same way. */
export function orderMatches<T extends { id: string; at: number }>(matches: readonly T[]): T[] {
  const byId = new Map<string, T>();
  for (const m of matches) if (!byId.has(m.id)) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const emptyFormat = (): FormatStats => ({ played: 0, wins: 0, draws: 0, losses: 0, bestScore: 0 });

export const countsForRating = (m: MatchRecord) => m.ranked && !m.flagged;

export function replayStanding(matches: readonly MatchRecord[]): ArenaStanding {
  let elo = ELO_START;
  let step = START_STEP;
  let peakElo = elo;
  let peakStep = step;
  let games = 0;
  let run = 0;
  const history: EloPoint[] = [];
  const stats: ArenaStats = {
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    winRate: 0,
    streak: 0,
    bestStreak: 0,
    reps: 0,
    bravo: 0,
    vsBots: 0,
    vsHumans: 0,
    byFormat: { sprint: emptyFormat(), marathon: emptyFormat(), race: emptyFormat() },
  };

  for (const m of orderMatches(matches)) {
    const { result } = m;
    const format = stats.byFormat[result.format];
    stats.played++;
    format.played++;
    stats.reps += result.me.reps;
    stats.bravo += result.me.bravo;
    if (m.opponent.kind === 'bot') stats.vsBots++;
    else stats.vsHumans++;
    format.bestScore = Math.max(format.bestScore, result.me.score);
    if (result.outcome === 'win') {
      stats.wins++;
      format.wins++;
      stats.streak++;
      stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
      if (result.format === 'race' && result.endReason === 'target') stats.fastestRaceMs = Math.min(stats.fastestRaceMs ?? Infinity, result.durationMs);
    } else {
      stats.streak = 0;
      if (result.outcome === 'draw') {
        stats.draws++;
        format.draws++;
      } else {
        stats.losses++;
        format.losses++;
      }
    }

    if (!countsForRating(m)) continue;
    const change = m.serverDelta !== undefined ? applyDelta(elo, m.serverDelta) : rate(elo, m.opponent.elo, result.outcome, games, run);
    elo = change.elo;
    step = updateRank(step, elo);
    games++;
    run = nextRun(run, result.outcome);
    peakElo = Math.max(peakElo, elo);
    peakStep = Math.max(peakStep, step);
    history.push({ matchId: m.id, at: m.at, elo, delta: change.delta, step, outcome: result.outcome, format: result.format, opponentElo: m.opponent.elo });
  }
  stats.winRate = stats.played ? stats.wins / stats.played : 0;
  return { elo, step, peakElo, peakStep, games, run, history, stats };
}

/** Rating and rank as they were at a moment in the past (start of a league week, say). */
export function standingAt(matches: readonly MatchRecord[], at: number): ArenaStanding {
  return replayStanding(matches.filter((m) => m.at < at));
}
