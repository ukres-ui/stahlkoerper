/**
 * What the quest system works on: the entries grouped by day, the values of one day and the shapes of a quest.
 * Nothing about quests is ever stored. Every quest, its progress and its reward is rebuilt from the logs.
 */
import type { AppData, DayKey, DayPlanType, FocusId } from './types';
import { ALL_PUSHUPS, PLANKS } from './exercises';

/** The ten quests of the first version. Their ids stay, old days (and old XP) are judged by them. */
export type QuestId =
  | 'pushTotal'
  | 'pushLight'
  | 'plankTotal'
  | 'moveMinutes'
  | 'protein'
  | 'water'
  | 'logMeals'
  | 'mobility'
  | 'quality'
  | 'weigh';

/** What was added in the second version of the quests. */
export type NewQuestId =
  | 'plankHold'
  | 'pyramid'
  | 'tempo'
  | 'formMaster'
  | 'beatWeek'
  | 'weakSpot'
  | 'recordTry'
  | 'wayKm'
  | 'longSession'
  | 'proteinMeals'
  | 'waterSeries'
  | 'newExercise'
  | 'doubleDay'
  | 'stretch'
  | 'varietyDay'
  | 'earlyBird';

export type QuestKind = QuestId | NewQuestId;

/** The area a quest belongs to. It gives the colour (--c-kraft and so on) and tells what a number is about. */
export type QuestArea = 'kraft' | 'ausdauer' | 'essen' | 'wasser' | 'entdecken';
export const QUEST_AREAS: readonly QuestArea[] = ['kraft', 'ausdauer', 'essen', 'wasser', 'entdecken'];

export type QuestLevel = 'easy' | 'normal' | 'hard';
export const QUEST_LEVELS: readonly QuestLevel[] = ['easy', 'normal', 'hard'];

/** Extra numbers a quest text needs. */
export interface QuestArg {
  /** Pyramid: repetitions of the first step and the number of steps up to the top. */
  step?: number;
  height?: number;
  /** Tempo: the time limit of the set in seconds. */
  seconds?: number;
  /** Form-Meister: needed form in percent and the least repetitions of the set. */
  quality?: number;
  reps?: number;
  /** Schlag den ...: weekday (0 = Monday) and the best value of that weekday before. */
  weekday?: number;
  reference?: number;
  /** Schwachstelle: the neglected group. */
  group?: FocusId;
  /** Neue Übung: an exercise to try, picked from those never done. */
  exercise?: string;
  /** Doppelschlag: the strength sets and the minutes of endurance asked for. */
  sets?: number;
  minutes?: number;
  /** Wasser-Serie and Eiweiß verteilen: the smallest portion that counts (ml or g). */
  portion?: number;
  /** Frühstarter: the hour before which the day has to start. */
  hour?: number;
}

/** One part of a quest that has several (strength and endurance, say). */
export interface QuestPart {
  key: 'strength' | 'cardio';
  progress: number;
  target: number;
  done: boolean;
}

export interface Quest {
  id: QuestKind;
  target: number;
  progress: number;
  done: boolean;
  /** Everything below is set for the quests of the second version (from QUESTS_SINCE on) and unset for the old ones. */
  area?: QuestArea;
  level?: QuestLevel;
  /** The main quest of the day. */
  main?: boolean;
  arg?: QuestArg;
  parts?: QuestPart[];
  /** Funken this quest pays on top of its XP when done. */
  funken?: number;
}

export interface QuestContext {
  max: number;
  dayType: DayPlanType;
  foodEnabled: boolean;
  /** Goals of that day from domain/goals.ts. Without them the profile values and factor 1 apply. */
  goals?: { proteinG: number; waterMl: number; questFactor: number };
}

/** From this day on the quests of the second version apply. Days before keep their old three quests and their XP. */
export const QUESTS_SINCE: DayKey = '2026-12-18';

export interface DayBucket {
  sets: AppData['sets'];
  sessions: AppData['sessions'];
  cardio: AppData['cardio'];
  food: AppData['food'];
  water: AppData['water'];
  checkins: AppData['checkins'];
  body: AppData['body'];
}

export type DayIndex = Map<DayKey, DayBucket>;

const emptyBucket = (): DayBucket => ({ sets: [], sessions: [], cardio: [], food: [], water: [], checkins: [], body: [] });
export const EMPTY_BUCKET: DayBucket = emptyBucket();

/** Groups all entries by day once, so looking at many days stays fast. */
export function indexByDay(data: AppData): DayIndex {
  const index: DayIndex = new Map();
  const bucket = (day: DayKey) => {
    let b = index.get(day);
    if (!b) {
      b = emptyBucket();
      index.set(day, b);
    }
    return b;
  };
  for (const s of data.sets) bucket(s.day).sets.push(s);
  for (const w of data.sessions) bucket(w.day).sessions.push(w);
  for (const c of data.cardio) bucket(c.day).cardio.push(c);
  for (const f of data.food) bucket(f.day).food.push(f);
  for (const w of data.water) bucket(w.day).water.push(w);
  for (const c of data.checkins) bucket(c.day).checkins.push(c);
  for (const b of data.body) bucket(b.day).body.push(b);
  return index;
}

/** The values of a day the ten old quests look at. Goals use them too (domain/goals.ts). */
export interface DayValues {
  pushups: number;
  plankSec: number;
  moveMin: number;
  protein: number;
  water: number;
  meals: number;
  mobility: number;
  quality: number;
  weigh: number;
}

export function dayValues(index: DayIndex, day: DayKey, implausible: ReadonlySet<string>): DayValues {
  const data = index.get(day) ?? EMPTY_BUCKET;
  let pushups = 0;
  let plankSec = 0;
  let quality = 0;
  for (const s of data.sets) {
    if (implausible.has(s.id)) continue;
    if (ALL_PUSHUPS.has(s.exerciseId)) {
      pushups += s.reps ?? 0;
      if (s.source === 'camera' && (s.quality ?? 0) >= 80 && (s.validReps ?? 0) >= 5) quality++;
    }
    if (PLANKS.has(s.exerciseId)) plankSec += s.seconds ?? 0;
  }
  let seconds = 0;
  for (const w of data.sessions) seconds += w.activeSeconds;
  for (const c of data.cardio) seconds += c.movingSeconds;
  let protein = 0;
  const meals = new Set<string>();
  for (const f of data.food) {
    protein += (f.snapshot.protein * f.grams) / 100;
    meals.add(f.meal);
  }
  let water = 0;
  for (const w of data.water) water += w.ml;
  const mobility = data.checkins.length || data.sessions.some((w) => w.templateId === 'mobility') ? 1 : 0;
  const weigh = data.body.some((b) => b.weightKg) ? 1 : 0;
  return { pushups, plankSec, moveMin: seconds / 60, protein, water, meals: meals.size, mobility, quality, weigh };
}
