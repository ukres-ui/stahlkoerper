/**
 * XP is always computed from the raw entries, never stored as truth (chapter 4.3).
 * Deleting an entry therefore removes its XP automatically.
 */
import type { AppData, DayKey, DayPlanType, ID } from './types';
import { ALL_PUSHUPS } from './exercises';
import { GAME } from './gamification.config';
import { addDays, weekStart } from './dates';
import { analyzePushups, countedReps } from './stats';
import { consecutiveTrainingDays } from './streak';
import { dailyQuests, firstRunDay, indexByDay, weeklyChallenge, type QuestContext } from './quests';
import { badgeById, badgeXp } from './badges';

export type XpReason =
  | 'reps'
  | 'workout'
  | 'cardio'
  | 'food'
  | 'weight'
  | 'record'
  | 'quest'
  | 'challenge'
  | 'regeneration'
  | 'badge';

export interface XpEntry {
  day: DayKey;
  amount: number;
  reason: XpReason;
  refId?: ID | string;
}

export interface XpResult {
  total: number;
  entries: XpEntry[];
  byDay: Map<DayKey, number>;
}

export interface XpInput {
  data: AppData;
  /** Badge ids with the day they were unlocked. */
  badges: { badgeId: string; day: DayKey }[];
  today: DayKey;
  /** Plan type of a day, needed to regenerate the quests of past days. */
  dayType: (day: DayKey) => DayPlanType;
  /** Maximum on a given day, used for quest difficulty. */
  maxOn: (day: DayKey) => number;
  /** Goals of a day (domain/goals.ts), so past quests are judged by the goals that applied then. */
  goalsOn?: (day: DayKey) => QuestContext['goals'];
}

export function computeXp({ data, badges, today, dayType, maxOn, goalsOn }: XpInput): XpResult {
  const entries: XpEntry[] = [];
  const add = (day: DayKey, amount: number, reason: XpReason, refId?: string) => {
    if (amount > 0) entries.push({ day, amount: Math.round(amount), reason, refId });
  };

  const analysis = analyzePushups(data.sets);

  // Repetitions: camera and player sets count fully, self counted sets are capped per day.
  const manualPerDay = new Map<DayKey, number>();
  for (const s of data.sets) {
    if (!ALL_PUSHUPS.has(s.exerciseId) || analysis.implausible.has(s.id)) continue;
    const reps = countedReps(s);
    if (reps <= 0) continue;
    if (s.source === 'tap' || s.source === 'manual' || s.source === 'tempo') {
      const used = manualPerDay.get(s.day) ?? 0;
      const allowed = Math.max(0, Math.min(reps * GAME.xp.perRep, GAME.xp.manualRepCapPerDay - used));
      manualPerDay.set(s.day, used + allowed);
      add(s.day, allowed, 'reps', s.id);
    } else {
      add(s.day, reps * GAME.xp.perRep, 'reps', s.id);
    }
  }

  // Records only count against an earlier real set.
  for (const record of analysis.records) {
    if (record.previous > 0) {
      add(record.day, GAME.xp.recordBase + GAME.xp.recordPerRepOver * (record.reps - record.previous), 'record', record.setId);
    }
  }

  for (const w of data.sessions) {
    if (w.activeSeconds < 60) continue;
    const minutes = Math.min(120, w.activeSeconds / 60);
    add(
      w.day,
      GAME.xp.workoutBase + GAME.xp.workoutPerMinute * minutes + (w.completed ? GAME.xp.workoutFullPlanBonus : 0),
      'workout',
      w.id,
    );
  }

  for (const c of data.cardio) {
    const minutes = c.movingSeconds / 60;
    const km = (c.distanceM ?? 0) / 1000;
    const plausibleKm = c.kind === 'bike' ? GAME.plausibility.maxBikeKm : GAME.plausibility.maxRunKm;
    if (minutes < 3 || minutes > GAME.plausibility.maxCardioMinutes || km > plausibleKm) continue;
    add(c.day, GAME.xp.cardioBase + GAME.xp.cardioPerMinute * minutes + GAME.xp.cardioPerKm * km, 'cardio', c.id);
  }

  for (const day of new Set(data.food.map((f) => f.day))) add(day, GAME.xp.firstFoodOfDay, 'food');
  for (const day of new Set(data.body.filter((b) => b.weightKg).map((b) => b.day))) add(day, GAME.xp.weightOfDay, 'weight');

  // Quests and weekly challenges of all days with entries.
  const index = indexByDay(data);
  const firstRun = firstRunDay(data);
  const days = [...index.keys()].filter((day) => day <= today).sort();
  const weeks = new Set<DayKey>();
  for (const day of days) {
    const ctx: QuestContext = { max: maxOn(day), dayType: dayType(day), foodEnabled: data.profile.foodEnabled, goals: goalsOn?.(day) };
    for (const quest of dailyQuests(data, index, day, ctx, analysis.implausible)) {
      if (quest.done) add(day, GAME.xp.quest, 'quest', quest.id);
    }
    // One challenge per week.
    const week = weekStart(day);
    if (!weeks.has(week)) {
      weeks.add(week);
      const challenge = weeklyChallenge(data, index, week, maxOn(week), analysis.implausible, firstRun);
      if (challenge.done) add(day, GAME.xp.weeklyChallenge, 'challenge', challenge.id);
    }
  }

  // Resting after several training days in a row is rewarded.
  const trained = new Set<DayKey>();
  for (const list of [data.sets, data.sessions, data.cardio]) for (const item of list) trained.add(item.day);
  const restCandidates = new Set<DayKey>();
  for (const day of trained) {
    const next = addDays(day, 1);
    if (next < today && !trained.has(next)) restCandidates.add(next);
  }
  for (const day of restCandidates) {
    if (consecutiveTrainingDays(trained, day) >= GAME.regenerationAfterDays) add(day, GAME.xp.regeneration, 'regeneration');
  }

  for (const unlocked of badges) {
    const def = badgeById(unlocked.badgeId);
    if (def) add(unlocked.day, badgeXp(def.tier), 'badge', unlocked.badgeId);
  }

  const byDay = new Map<DayKey, number>();
  let total = 0;
  for (const e of entries) {
    total += e.amount;
    byDay.set(e.day, (byDay.get(e.day) ?? 0) + e.amount);
  }
  return { total, entries, byDay };
}
