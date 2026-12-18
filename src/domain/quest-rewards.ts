/**
 * What the quests pay. XP stays what it was (15 for every finished quest, paid by domain/xp.ts), the difference between an
 * easy and a hard quest, the main quest, a finished day and the weekly series is paid in Funken. Like everything else the
 * Funken are rebuilt from the logs: delete an entry and its reward is gone, two devices always agree.
 */
import type { QuestLevel } from './quest-data';

/** Funken for a finished quest, by level. */
export const LEVEL_FUNKEN: Record<QuestLevel, number> = { easy: 1, normal: 2, hard: 3 };
/** The main quest of the day pays this on top. */
export const MAIN_FUNKEN = 2;
/** Every quest of the day done: this much, plus one more for each day in a row (up to CHAIN_EXTRA_MAX extra). */
export const DAY_DONE_FUNKEN = 2;
export const CHAIN_EXTRA_MAX = 3;

/**
 * The weekly series: the main quest done on 1, 2 and 3 different days of the week. Each stage pays once, the last one pays most.
 * A week without it costs nothing.
 */
export const SERIES = {
  stages: [1, 2, 3],
  funken: [2, 3, 8],
} as const;

export const questFunken = (level: QuestLevel, main: boolean): number => LEVEL_FUNKEN[level] + (main ? MAIN_FUNKEN : 0);

/** The bonus of a finished day. `chain` counts this day and the finished days right before it (1 = just this day). */
export const dayDoneFunken = (chain: number): number => DAY_DONE_FUNKEN + Math.min(CHAIN_EXTRA_MAX, Math.max(0, chain - 1));

/** Funken of all stages reached with `days` main quests done in the week. */
export const seriesFunken = (days: number): number => SERIES.stages.reduce((sum, need, i) => (days >= need ? sum + SERIES.funken[i]! : sum), 0);
