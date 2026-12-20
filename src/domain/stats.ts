import type { AppData, DayKey, SetLog } from './types';
import { ALL_PUSHUPS, PLANKS, RECORD_PUSHUPS } from './exercises';
import { GAME } from './gamification.config';
import { weekStart } from './dates';
import { proteinTarget } from './nutrition';

/** Repetitions of a set that may count for XP and records. Camera sets only count valid reps. */
export function countedReps(set: SetLog): number {
  const reps = set.reps ?? 0;
  if (set.source !== 'camera') return reps;
  // Upward corrections after a camera set never create a camera record (chapter 6.6).
  return Math.min(reps, set.validReps ?? reps);
}

export function isImplausible(reps: number, previousBest: number): boolean {
  const p = GAME.plausibility;
  if (reps > p.maxRepsPerSet) return true;
  return previousBest >= p.minBest && reps > previousBest * p.jumpFactor + p.jumpOffset;
}

export interface RecordEvent {
  setId: string;
  day: DayKey;
  at: number;
  reps: number;
  previous: number;
  camera: boolean;
}

export interface PushAnalysis {
  best: number;
  bestSet?: SetLog;
  /** Chronological list of every new personal record. */
  records: RecordEvent[];
  implausible: Set<string>;
}

/** Walks all sets in time order and finds records and typos. */
export function analyzePushups(sets: SetLog[]): PushAnalysis {
  const ordered = sets.filter((s) => ALL_PUSHUPS.has(s.exerciseId) && (s.reps ?? 0) > 0).sort((a, b) => a.at - b.at);
  let best = 0;
  let bestSet: SetLog | undefined;
  const records: RecordEvent[] = [];
  const implausible = new Set<string>();
  for (const set of ordered) {
    const reps = countedReps(set);
    if (set.source !== 'camera' && isImplausible(reps, best)) {
      implausible.add(set.id);
      continue;
    }
    if (!RECORD_PUSHUPS.has(set.exerciseId)) continue;
    if (reps > best) {
      records.push({ setId: set.id, day: set.day, at: set.at, reps, previous: best, camera: set.source === 'camera' });
      best = reps;
      bestSet = set;
    }
  }
  return { best, bestSet, records, implausible };
}

export interface Stats {
  record: number;
  recordCamera: boolean;
  recordDay?: DayKey;
  recordSetId?: string;
  totalPushups: number;
  pushByDay: Map<DayKey, number>;
  bestSetByDay: Map<DayKey, number>;
  maxDayPushups: number;
  maxDayPushupsDay?: DayKey;
  longestPlankSec: number;
  longestPlankDay?: DayKey;
  workouts: number;
  coreWorkouts: number;
  cardioSessions: number;
  cardioKm: number;
  cardioMinutes: number;
  longestRunKm: number;
  longestRunId?: string;
  fastestKmSec?: number;
  fastestKmId?: string;
  foodDays: number;
  proteinGoalDays: number;
  waterGoalDays: number;
  qualitySets: number;
  cameraValidReps: number;
  variants: number;
  earlySessions: number;
  restCheckins: number;
  /** Days with real physical activity (sets, workouts, cardio). */
  trainingDays: Set<DayKey>;
  /** Training days plus rest check-ins (used for the streak). */
  activeDays: Set<DayKey>;
  weeksWithThree: number;
  implausibleSets: Set<string>;
}

const add = (map: Map<DayKey, number>, key: DayKey, value: number) => map.set(key, (map.get(key) ?? 0) + value);

export function computeStats(data: AppData): Stats {
  const push = analyzePushups(data.sets);
  const pushByDay = new Map<DayKey, number>();
  const bestSetByDay = new Map<DayKey, number>();
  const trainingDays = new Set<DayKey>();
  const variants = new Set<string>();
  let totalPushups = 0;
  let longestPlankSec = 0;
  let longestPlankDay: DayKey | undefined;
  let qualitySets = 0;
  let cameraValidReps = 0;

  for (const s of data.sets) {
    const reps = s.reps ?? 0;
    if (reps <= 0 && !(s.seconds && s.seconds > 0)) continue;
    trainingDays.add(s.day);
    if (ALL_PUSHUPS.has(s.exerciseId) && reps > 0 && !push.implausible.has(s.id)) {
      variants.add(s.exerciseId);
      const counted = countedReps(s);
      totalPushups += counted;
      add(pushByDay, s.day, counted);
      if (RECORD_PUSHUPS.has(s.exerciseId)) bestSetByDay.set(s.day, Math.max(bestSetByDay.get(s.day) ?? 0, counted));
      if (s.source === 'camera') {
        cameraValidReps += counted;
        if ((s.quality ?? 0) >= 90 && counted >= 5) qualitySets++;
      }
    }
    if (PLANKS.has(s.exerciseId) && (s.seconds ?? 0) > longestPlankSec) {
      longestPlankSec = s.seconds!;
      longestPlankDay = s.day;
    }
  }

  let maxDayPushups = 0;
  let maxDayPushupsDay: DayKey | undefined;
  for (const [day, n] of pushByDay) {
    if (n > maxDayPushups) {
      maxDayPushups = n;
      maxDayPushupsDay = day;
    }
  }

  let coreWorkouts = 0;
  let earlySessions = 0;
  for (const w of data.sessions) {
    trainingDays.add(w.day);
    if (w.templateId.startsWith('core')) coreWorkouts++;
    if (new Date(w.startedAt).getHours() < 8) earlySessions++;
  }

  let cardioKm = 0;
  let cardioSeconds = 0;
  let longestRunKm = 0;
  let longestRunId: string | undefined;
  let fastestKmSec: number | undefined;
  let fastestKmId: string | undefined;
  for (const c of data.cardio) {
    trainingDays.add(c.day);
    const km = (c.distanceM ?? 0) / 1000;
    cardioKm += km;
    cardioSeconds += c.movingSeconds;
    if (c.kind === 'run' && km > longestRunKm) {
      longestRunKm = km;
      longestRunId = c.id;
    }
    if (c.kind === 'run' && c.bestKmSec && (!fastestKmSec || c.bestKmSec < fastestKmSec)) {
      fastestKmSec = c.bestKmSec;
      fastestKmId = c.id;
    }
  }

  const proteinByDay = new Map<DayKey, number>();
  for (const f of data.food) add(proteinByDay, f.day, (f.snapshot.protein * f.grams) / 100);
  const target = proteinTarget(data.profile);
  let proteinGoalDays = 0;
  for (const v of proteinByDay.values()) if (target > 0 && v >= target) proteinGoalDays++;

  const waterByDay = new Map<DayKey, number>();
  for (const w of data.water) add(waterByDay, w.day, w.ml);
  let waterGoalDays = 0;
  for (const v of waterByDay.values()) if (data.profile.waterGoalMl > 0 && v >= data.profile.waterGoalMl) waterGoalDays++;

  const activeDays = new Set(trainingDays);
  for (const c of data.checkins) activeDays.add(c.day);

  const perWeek = new Map<DayKey, number>();
  for (const d of trainingDays) add(perWeek, weekStart(d), 1);
  let weeksWithThree = 0;
  for (const n of perWeek.values()) if (n >= 3) weeksWithThree++;

  const recordEvent = push.records[push.records.length - 1];
  return {
    record: push.best,
    recordCamera: recordEvent?.camera ?? false,
    recordDay: recordEvent?.day,
    recordSetId: recordEvent?.setId,
    totalPushups,
    pushByDay,
    bestSetByDay,
    maxDayPushups,
    maxDayPushupsDay,
    longestPlankSec,
    longestPlankDay,
    workouts: data.sessions.length,
    coreWorkouts,
    cardioSessions: data.cardio.length,
    cardioKm,
    cardioMinutes: Math.round(cardioSeconds / 60),
    longestRunKm,
    longestRunId,
    fastestKmSec,
    fastestKmId,
    foodDays: new Set(data.food.map((f) => f.day)).size,
    proteinGoalDays,
    waterGoalDays,
    qualitySets,
    cameraValidReps,
    variants: variants.size,
    earlySessions,
    // One per day: two devices can each hold a check-in for the same day after a sync.
    restCheckins: new Set(data.checkins.map((c) => c.day)).size,
    trainingDays,
    activeDays,
    weeksWithThree,
    implausibleSets: push.implausible,
  };
}

/** Value used to size sets: real record, otherwise the onboarding estimate. */
export const effectiveMax = (record: number, startMax: number) => (record > 0 ? Math.max(record, 0) : startMax);
