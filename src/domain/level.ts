import { GAME } from './gamification.config';

/** level = floor(sqrt(xp / 60)) + 1 (appendix B). */
export const levelOf = (xp: number) => Math.floor(Math.sqrt(Math.max(0, xp) / GAME.level.divisor)) + 1;

export const levelStartXp = (level: number) => GAME.level.divisor * (level - 1) ** 2;

export interface LevelProgress {
  level: number;
  xp: number;
  intoLevel: number;
  neededForLevel: number;
  toNext: number;
  ratio: number;
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelOf(xp);
  const start = levelStartXp(level);
  const next = levelStartXp(level + 1);
  return {
    level,
    xp,
    intoLevel: xp - start,
    neededForLevel: next - start,
    toNext: next - xp,
    ratio: (xp - start) / (next - start),
  };
}

/** Index into the list of rank names: a new name every two levels up to 16, then every five levels. */
export function rankIndex(level: number): number {
  if (level < 17) return Math.floor((level - 1) / 2);
  if (level < 20) return 7;
  return 8 + Math.min(4, Math.floor((level - 20) / 5));
}

/** First level that carries the name with this index (for the table of the rules page). */
export function rankStartLevel(index: number): number {
  let level = 1;
  while (level < 100 && rankIndex(level) < index) level++;
  return level;
}
