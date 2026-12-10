/** Finding a bot opponent: a fitting one by chance, or the whole list to choose from. */
import { BOTS, type Bot } from './bots';
import { ratePreview } from './elo';

export interface PickOptions {
  /** Opponent of the last duel: never the same one twice in a row. */
  lastBotId?: string;
  /** Random source 0..1, `Math.random` by default. */
  random?: () => number;
  /** Half width of the Elo range to start with. */
  range?: number;
}

/**
 * A bot near the own rating. The range starts at ±150 and grows until at least four candidates are inside; closer
 * bots are a little more likely, but not certain, so the opponents change.
 */
export function pickBotOpponent(elo: number, options: PickOptions = {}): Bot {
  const random = options.random ?? Math.random;
  const pool = BOTS.filter((b) => b.id !== options.lastBotId);
  let range = options.range ?? 150;
  let candidates = pool.filter((b) => Math.abs(b.elo - elo) <= range);
  while (candidates.length < 4 && candidates.length < pool.length) {
    range += 75;
    candidates = pool.filter((b) => Math.abs(b.elo - elo) <= range);
  }
  const weights = candidates.map((b) => 1.4 - Math.abs(b.elo - elo) / range);
  let roll = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i]!;
    if (roll <= 0) return candidates[i]!;
  }
  return candidates[candidates.length - 1]!;
}

export interface BotChoice {
  bot: Bot;
  /** Bot Elo minus own Elo. */
  diff: number;
  /** Chance to win by the ratings, 0..1. */
  winChance: number;
  /** Elo change for a win, a draw and a loss. */
  win: number;
  draw: number;
  loss: number;
  /** Inside the range the search would pick from. */
  fair: boolean;
}

/** All bots for "Gegner selbst wählen", weakest first, with what each duel is worth. */
export function botChoices(elo: number, gamesPlayed: number, run = 0): BotChoice[] {
  return [...BOTS]
    .sort((a, b) => a.elo - b.elo)
    .map((bot) => {
      const preview = ratePreview(elo, bot.elo, gamesPlayed, run);
      return { bot, diff: bot.elo - elo, winChance: preview.winChance, win: preview.win, draw: preview.draw, loss: preview.loss, fair: Math.abs(bot.elo - elo) <= 150 };
    });
}

/**
 * How wide the search for human opponents may be after waiting a while (the lobby on the server uses the same
 * idea): ±100 at once, growing by 50 every 2 s, at most ±500.
 */
export const humanSearchRange = (waitedMs: number) => Math.min(500, 100 + Math.floor(waitedMs / 2000) * 50);

/** After this long without a human opponent the duel goes to a bot. Between 8 and 12 s, so it does not feel timed. */
export const botFallbackAfterMs = (random: () => number = Math.random) => 8000 + Math.round(random() * 4000);
