/**
 * Funken and titles from the arena. Like all Funken they are never stored: they follow from the matches, the
 * highest rank reached, the beaten stages and the finished league weeks, so two devices always agree.
 * The sum is added to the Funken of training in `computeFunken` (domain/shop.ts, parameter `bonus`).
 */
import type { DayKey } from '../types';
import { CAMPAIGN } from './bosses';
import type { WeekResult } from './league';
import { RANK_STEPS, TIERS, type TierKey } from './ranks';
import { START_STEP, countsForRating, orderMatches, type ArenaStanding } from './standing';
import type { CampaignRow, MatchOutcome, MatchRecord } from './types';

/** Funken per rated duel. Small on purpose: the push-ups themselves already pay through XP. */
export const MATCH_FUNKEN: Record<MatchOutcome, number> = { win: 6, draw: 4, loss: 2 };
/** Only the first duels of a day pay, so nobody grinds bots for Funken. */
export const PAID_MATCHES_PER_DAY = 8;

/** Funken of each match (0 for unpaid ones), keyed by match id. */
export function matchFunken(matches: readonly MatchRecord[]): Map<string, number> {
  const paid = new Map<DayKey, number>();
  const result = new Map<string, number>();
  for (const m of orderMatches(matches)) {
    const count = paid.get(m.day) ?? 0;
    // Leaving right away without a single push-up pays nothing.
    const pays = countsForRating(m) && m.result.me.reps > 0 && count < PAID_MATCHES_PER_DAY;
    if (pays) paid.set(m.day, count + 1);
    result.set(m.id, pays ? MATCH_FUNKEN[m.result.outcome] : 0);
  }
  return result;
}

const TIER_BONUS: Partial<Record<TierKey, number>> = { silber: 60, gold: 120, platin: 200, titan: 320, legende: 600 };

/** One-time Funken for reaching a rank step for the first time. Steps at or below the starting rank pay nothing. */
export function stepReward(stepIndex: number): number {
  const step = RANK_STEPS[stepIndex];
  if (!step || stepIndex <= START_STEP) return 0;
  const firstOfTier = RANK_STEPS[stepIndex - 1]?.tier.key !== step.tier.key;
  return 15 + (firstOfTier ? (TIER_BONUS[step.tier.key] ?? 0) : 0);
}

export function rankFunken(peakStep: number): number {
  let total = 0;
  for (let i = START_STEP + 1; i <= peakStep; i++) total += stepReward(i);
  return total;
}

export function campaignFunken(rows: readonly CampaignRow[]): number {
  const cleared = new Set(rows.filter((r) => r.clearedAt !== undefined).map((r) => r.id));
  return CAMPAIGN.reduce((sum, stage) => sum + (cleared.has(stage.id) ? stage.reward.funken : 0), 0);
}

export interface ArenaFunken {
  matches: number;
  ranks: number;
  campaign: number;
  league: number;
  total: number;
}

export interface ArenaFunkenInput {
  matches: readonly MatchRecord[];
  peakStep: number;
  campaign: readonly CampaignRow[];
  /** Results of finished league weeks only. */
  weeks: readonly WeekResult[];
}

export function arenaFunken(input: ArenaFunkenInput): ArenaFunken {
  let matches = 0;
  for (const value of matchFunken(input.matches).values()) matches += value;
  const ranks = rankFunken(input.peakStep);
  const campaign = campaignFunken(input.campaign);
  const league = input.weeks.reduce((sum, w) => sum + w.funken, 0);
  return { matches, ranks, campaign, league, total: matches + ranks + campaign + league };
}

export type TitleKind = 'boss' | 'rank' | 'feat';

export interface ArenaTitle {
  /** Key of the text in `arenaTitles` (i18n). */
  id: string;
  kind: TitleKind;
}

const FEATS: readonly { id: string; earned: (s: ArenaStanding, weeks: readonly WeekResult[]) => boolean }[] = [
  { id: 'wins-10', earned: (s) => s.stats.wins >= 10 },
  { id: 'wins-50', earned: (s) => s.stats.wins >= 50 },
  { id: 'wins-200', earned: (s) => s.stats.wins >= 200 },
  { id: 'streak-5', earned: (s) => s.stats.bestStreak >= 5 },
  { id: 'streak-10', earned: (s) => s.stats.bestStreak >= 10 },
  { id: 'bravo-25', earned: (s) => s.stats.bravo >= 25 },
  { id: 'sprint-40', earned: (s) => s.stats.byFormat.sprint.bestScore >= 40 },
  { id: 'marathon-50', earned: (s) => s.stats.byFormat.marathon.bestScore >= 50 },
  { id: 'league-podium', earned: (_, weeks) => weeks.some((w) => w.place <= 3 && w.reps > 0) },
  { id: 'league-first', earned: (_, weeks) => weeks.some((w) => w.place === 1 && w.reps > 0) },
];

/** Every title there is: one per boss, one per tier from Silber up, and a few feats. */
export const ARENA_TITLES: readonly ArenaTitle[] = [
  ...CAMPAIGN.flatMap((s) => (s.reward.title ? [{ id: s.reward.title, kind: 'boss' as const }] : [])),
  ...TIERS.filter((t) => t.from >= 1200).map((t) => ({ id: `rank-${t.key}`, kind: 'rank' as const })),
  ...FEATS.map((f) => ({ id: f.id, kind: 'feat' as const })),
];

/** Ids of the titles the player may wear. Rank titles stay after a demotion (the peak counts). */
export function earnedTitles(standing: ArenaStanding, campaign: readonly CampaignRow[], weeks: readonly WeekResult[] = []): string[] {
  const cleared = new Set(campaign.filter((r) => r.clearedAt !== undefined).map((r) => r.id));
  const peakTier = RANK_STEPS[standing.peakStep]?.tier;
  return ARENA_TITLES.filter((title) => {
    if (title.kind === 'boss') return CAMPAIGN.some((s) => s.reward.title === title.id && cleared.has(s.id));
    if (title.kind === 'rank') return !!peakTier && peakTier.from >= (TIERS.find((t) => `rank-${t.key}` === title.id)?.from ?? Infinity);
    return FEATS.find((f) => f.id === title.id)?.earned(standing, weeks) ?? false;
  }).map((t) => t.id);
}
