/**
 * Shared types of the arena (duels, ranks, campaign, league). Neutral on purpose: the network client and the
 * server use the same shapes, so nothing in here depends on the browser or the database.
 */
import type { DayKey, Row } from '../types';

export type MatchFormat = 'sprint' | 'marathon' | 'race';
export const MATCH_FORMATS: readonly MatchFormat[] = ['sprint', 'marathon', 'race'];

export type MatchOutcome = 'win' | 'draw' | 'loss';

/** Why a duel ended. `out`: marathon elimination, `cap`: upper limit of a marathon, `forfeit`: somebody gave up or left. */
export type MatchEndReason = 'time' | 'target' | 'out' | 'cap' | 'forfeit';

/** What one participant achieved. `score` is what decides the duel: real repetitions plus Bravo extras. */
export interface MatchSide {
  reps: number;
  bravo: number;
  score: number;
  /** Marathon: milliseconds after the start at which this side was eliminated. */
  outAtMs?: number;
  /** Race: milliseconds after the start at which the target was reached. */
  finishedAtMs?: number;
}

/** Result of one duel, seen from "me". The server sends the same shape to each player from their own view. */
export interface MatchResult {
  format: MatchFormat;
  /** From the start signal to the end. */
  durationMs: number;
  me: MatchSide;
  opponent: MatchSide;
  outcome: MatchOutcome;
  endReason: MatchEndReason;
}

export interface MatchOpponent {
  kind: 'bot' | 'human';
  /** Bot id (`b07`) or the public player id the server derived. Never an account address. */
  id: string;
  /** Nickname as shown. */
  name: string;
  /** Elo before the duel. */
  elo: number;
}

/** Rating change computed by the server for an online duel. It is taken over as it is. */
export interface ServerRating {
  delta: number;
  /** Elo of the player on the server after the duel, for information only. */
  eloAfter?: number;
}

/** One stored duel. Rows are only ever added, so two devices merge them by id. */
export interface MatchRecord extends Row {
  /** End of the duel (timestamp). The rating is replayed in this order. */
  at: number;
  day: DayKey;
  /** Counts for Elo and rank. */
  ranked: boolean;
  opponent: MatchOpponent;
  result: MatchResult;
  /** Online duels: the change the server decided. Bot duels leave this out and are computed locally. */
  serverDelta?: number;
  /** The own repetition times failed the plausibility check: stored, but without rating. */
  flagged?: boolean;
}

/** Settings of the arena. Elo and rank in here are a cache: the truth is the replay of all matches (standing.ts). */
export interface ArenaProfileRow extends Row {
  id: 'me';
  /** Shown to other players. Empty: not chosen yet (bots and bosses work without). */
  nickname: string;
  /** Takes part in the weekly league. */
  leagueOptIn: boolean;
  /** Chosen title (id from titles), empty for none. */
  title: string;
  elo: number;
  /** Index into RANK_STEPS. */
  rankStep: number;
  peakElo: number;
  peakStep: number;
  /** Rated duels played. */
  games: number;
  /** Last bot opponent, so the search does not pick the same one twice in a row. */
  lastBotId?: string;
}

/** Progress of one campaign stage. Merged by maximum. */
export interface CampaignRow extends Row {
  /** Stage id, e.g. `c1-m1` or `c1-boss`. */
  id: string;
  /** First victory, unset while the stage was only tried. */
  clearedAt?: number;
  attempts: number;
  /** Best result: 1 to 3 stars, 0 without a victory. */
  stars: number;
  /** Fastest victory (fight clock without the granted breaks). */
  bestMs?: number;
}

/** Final result of a league week as the server reports it. */
export interface LeagueServerResult {
  place: number;
  size: number;
  reps: number;
  funken: number;
}

/** One week in which the player took part in the league. Without `server` the result is computed locally with bots. */
export interface LeagueWeekRow extends Row {
  /** ISO week key, e.g. `2026-W50`. */
  id: string;
  /** Tier key at the moment of joining (the league of that week). */
  tier: string;
  server?: LeagueServerResult;
}

export interface ArenaTables {
  arenaProfile: ArenaProfileRow[];
  arenaMatches: MatchRecord[];
  arenaCampaign: CampaignRow[];
  arenaLeague: LeagueWeekRow[];
}
