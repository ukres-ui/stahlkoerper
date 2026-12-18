/**
 * What the quests added up to: the Funken they paid, how long the chain of finished days is and where the weekly series stands.
 * Rebuilt from the logs on every change, like XP. Nothing is stored, a missed day costs nothing but the chain.
 */
import type { AppData, DayKey } from './types';
import { addDays, weekStart } from './dates';
import { QUESTS_SINCE, type DayIndex, type Quest, type QuestContext } from './quest-data';
import { dailyBoard } from './quest-board';
import { SERIES, dayDoneFunken, seriesFunken } from './quest-rewards';

export interface QuestWeek {
  /** Monday of the week. */
  start: DayKey;
  /** Days of this week with the main quest done. */
  mainDays: number;
  /** Stages of the series reached (0 to 3) and the Funken they paid. */
  reached: number;
  funken: number;
}

export interface QuestToday {
  /** Funken earned today so far: the finished quests and the bonus of a finished day. */
  funken: number;
  /** What the day pays when everything is done. */
  possible: number;
  /** Days in a row with everything done. Counts today once it is done, otherwise it ends yesterday. */
  chain: number;
  /** What a finished day pays today (grows with the chain). */
  bonus: number;
  allDone: boolean;
}

export interface QuestState {
  /** All Funken the quests paid since QUESTS_SINCE. */
  funken: number;
  today: QuestToday;
  week: QuestWeek;
}

export interface QuestStateInput {
  data: AppData;
  index: DayIndex;
  today: DayKey;
  implausible: ReadonlySet<string>;
  /** The situation of a day (maximum, plan type, goals), the same the XP calculation uses. */
  ctxOn: (day: DayKey) => QuestContext;
}

const sumFunken = (quests: readonly Quest[], only?: (q: Quest) => boolean) => quests.reduce((sum, q) => (!only || only(q) ? sum + (q.funken ?? 0) : sum), 0);

export function computeQuestState({ data, index, today, implausible, ctxOn }: QuestStateInput): QuestState {
  const days = [...index.keys()].filter((d) => d >= QUESTS_SINCE && d <= today).sort();
  const chain = new Map<DayKey, number>();
  const mainByWeek = new Map<DayKey, number>();
  let funken = 0;

  for (const day of days) {
    const quests = dailyBoard(data, index, day, ctxOn(day), implausible);
    funken += sumFunken(quests, (q) => q.done);
    if (quests.some((q) => q.main && q.done)) {
      const week = weekStart(day);
      mainByWeek.set(week, (mainByWeek.get(week) ?? 0) + 1);
    }
    if (quests.length && quests.every((q) => q.done)) {
      const length = (chain.get(addDays(day, -1)) ?? 0) + 1;
      chain.set(day, length);
      funken += dayDoneFunken(length);
    }
  }
  for (const mainDays of mainByWeek.values()) funken += seriesFunken(mainDays);

  const start = weekStart(today);
  const mainDays = mainByWeek.get(start) ?? 0;
  const week: QuestWeek = { start, mainDays, reached: SERIES.stages.filter((need) => mainDays >= need).length, funken: seriesFunken(mainDays) };

  // Today may have no entries yet and so is not in the loop above.
  const board = today >= QUESTS_SINCE ? dailyBoard(data, index, today, ctxOn(today), implausible) : [];
  const allDone = board.length > 0 && board.every((q) => q.done);
  const before = chain.get(addDays(today, -1)) ?? 0;
  const bonus = dayDoneFunken(before + 1);
  return {
    funken,
    today: {
      funken: sumFunken(board, (q) => q.done) + (allDone ? bonus : 0),
      possible: sumFunken(board) + bonus,
      chain: allDone ? before + 1 : before,
      bonus,
      allDone,
    },
    week,
  };
}
