/**
 * The Glutdrache. It grows from the XP that training already earns (domain/xp.ts), nothing is counted twice or anew.
 * Stored are only its name and the stages already celebrated, as free lines in the shop log (see domain/loot.ts).
 * It never shrinks and never dies.
 */
import type { DayKey, ShopEntry } from './types';
import type { XpEntry, XpReason } from './xp';

export type Stage = 1 | 2 | 3 | 4 | 5;
export const LAST_STAGE: Stage = 5;

/** Training XP from which a stage is reached. */
export const STAGE_XP: readonly number[] = [0, 150, 900, 3000, 8000];

/** XP that comes from the body moving (or resting after it). Food, weight, quests and badges do not feed the dragon. */
const GROWTH: ReadonlySet<XpReason> = new Set(['reps', 'workout', 'cardio', 'record', 'challenge', 'regeneration']);
/** Used for the estimate while there is no training day to average. */
const TYPICAL_TRAINING_XP = 90;

export const growthXp = (entries: readonly XpEntry[]) => entries.reduce((sum, e) => (GROWTH.has(e.reason) ? sum + e.amount : sum), 0);

export const stageForXp = (xp: number): Stage => STAGE_XP.reduce<number>((stage, from, i) => (xp >= from ? i + 1 : stage), 1) as Stage;

export interface Growth {
  xp: number;
  /** The stage on screen: the last one that was celebrated. */
  stage: Stage;
  /** Training has reached the next stage and the ceremony is waiting. */
  ready: boolean;
  next?: Stage;
  /** XP still missing to the next stage. */
  missing: number;
  /** Way from this stage to the next, 0..1. */
  ratio: number;
  /** Roughly how many trainings are missing, from the own average. */
  trainingsToGo: number;
}

export function growth(entries: readonly XpEntry[], seen: Stage): Growth {
  const xp = growthXp(entries);
  const base = { xp, stage: seen, ready: stageForXp(xp) > seen };
  if (seen >= LAST_STAGE) return { ...base, ready: false, missing: 0, ratio: 1, trainingsToGo: 0 };
  const from = STAGE_XP[seen - 1]!;
  const to = STAGE_XP[seen]!;
  const perDay = new Map<DayKey, number>();
  for (const e of entries) if (e.reason === 'reps' || e.reason === 'workout' || e.reason === 'cardio') perDay.set(e.day, (perDay.get(e.day) ?? 0) + e.amount);
  const recent = [...perDay].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 10);
  const average = recent.length ? recent.reduce((sum, [, v]) => sum + v, 0) / recent.length : TYPICAL_TRAINING_XP;
  const missing = Math.max(0, to - xp);
  return {
    ...base,
    next: (seen + 1) as Stage,
    missing,
    ratio: Math.min(1, Math.max(0, (xp - from) / (to - from))),
    trainingsToGo: Math.ceil(missing / Math.max(30, average)),
  };
}

export type Mood = 'egg' | 'happy' | 'ready' | 'sleepy' | 'night' | 'hungry' | 'cold';

export interface MoodInput {
  stage: Stage;
  trainedToday: boolean;
  /** Rest day of the plan, vacation or a rest check-in. */
  restDay: boolean;
  /** Planned training days since the last activity (domain/schedule.ts). */
  missed: number;
  hour: number;
}

/** How the dragon feels. Training today always wins; missed days only make it long for the next one. */
export function moodOf({ stage, trainedToday, restDay, missed, hour }: MoodInput): Mood {
  if (stage === 1) return 'egg';
  if (hour >= 22 || hour < 6) return 'night';
  if (trainedToday) return 'happy';
  if (restDay) return 'sleepy';
  if (missed >= 3) return 'cold';
  if (missed >= 1) return 'hungry';
  return 'ready';
}

const SEEN = 'pet:seen:';
const NAME = 'pet:name:';
export const MAX_NAME = 14;

export function readPet(log: readonly ShopEntry[]): { name?: string; seen: Stage } {
  let seen = 1;
  let name: string | undefined;
  let namedAt = -1;
  for (const e of log) {
    if (e.id.startsWith(SEEN)) {
      const stage = Number(e.id.slice(SEEN.length));
      if (Number.isInteger(stage) && stage > seen && stage <= LAST_STAGE) seen = stage;
    } else if (e.id.startsWith(NAME) && e.at > namedAt) {
      namedAt = e.at;
      name = cleanName(e.id.slice(NAME.length)) || undefined;
    }
  }
  return { name, seen: seen as Stage };
}

export const cleanName = (raw: string) => raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();

export const seenMarker = (stage: Stage, day: DayKey, at: number): ShopEntry => ({ id: `${SEEN}${stage}`, day, at });
export const nameMarker = (name: string, day: DayKey, at: number): ShopEntry => ({ id: `${NAME}${cleanName(name)}`, day, at });
