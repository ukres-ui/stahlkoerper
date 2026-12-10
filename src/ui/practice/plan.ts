/**
 * Plan of one practice (sets, amount, pause), what the person chose last time, and saving the
 * finished sets into the same tables the training uses, so XP, streak and history count them.
 */
import { appData, derived, profile } from '../../data/store';
import { addSet, getMeta, saveSession, setMeta, updateSet } from '../../data/repo';
import { newId } from '../../data/db';
import { toDayKey } from '../../domain/dates';
import { DEFAULT_WEIGHT_KG } from '../../domain/energy';
import { exercise } from '../../domain/exercises';
import type { HintKey } from '../../domain/exercise-track/spec';
import { practiceMode, type PracticeMode } from '../../domain/exercise-track/specs';
import { practiceDefaults, practiceLevel, type PracticePlan } from '../../domain/practice';
import type { SetSource } from '../../domain/types';
import { stepsKcal } from '../../domain/workouts';
import { coach } from '../../i18n/coach.de';
import { exerciseName } from '../../i18n/exercises.de';
import { clock, plural } from '../../i18n/format';
import { common } from '../../i18n/de';

export interface Choice {
  sets: number;
  amount: number;
  rest: number;
  /** Only set when the person picked another way than the best one. */
  mode?: PracticeMode;
}

/** One stretch of work: a set, or one side of a held set of a one-sided exercise. */
export interface Unit {
  set: number;
  side?: 'left' | 'right';
  /** Pause after this unit in seconds. */
  rest: number;
}

export interface UnitResult {
  /** All repetitions counted, both sides together. */
  reps: number;
  /** Hold: seconds in good form. Timer: seconds that ran. 0 for repetition sets. */
  seconds: number;
  /** Time spent working, for XP and calories. */
  activeSeconds: number;
  source: SetSource;
  quality?: number;
  formScore?: number;
  manual?: number;
  invalid?: number;
  repTimes?: number[];
  bodyScore?: number;
  minElbow?: number;
  hints?: { hint: HintKey; count: number }[];
}

export const isTimed = (id: string) => exercise(id)?.measure === 'seconds';
export const isPerSide = (id: string) => !!exercise(id)?.perSide;

export function suggestion(id: string): PracticePlan {
  const ex = exercise(id);
  const d = derived.value;
  const level = practiceLevel(ex?.family ?? 'core', d.coreLevel, d.max);
  return practiceDefaults(id, level, { longestPlankSec: d.stats.longestPlankSec, maxPushups: d.max });
}

export const levelOfPerson = (id: string) => practiceLevel(exercise(id)?.family ?? 'core', derived.value.coreLevel, derived.value.max);

const key = (id: string) => `practice:${id}`;

export async function loadChoice(id: string): Promise<Choice> {
  const base = suggestion(id);
  const stored = await getMeta<Partial<Choice>>(key(id)).catch(() => undefined);
  return {
    sets: stored?.sets ?? base.sets,
    amount: stored?.amount ?? base.amount,
    rest: stored?.rest ?? base.rest,
    mode: stored?.mode,
  };
}

export const storeChoice = (id: string, choice: Choice) => void setMeta(key(id), choice).catch(() => undefined);

/** Ways to do this exercise, the best one first. */
export function modesFor(id: string): PracticeMode[] {
  const best = practiceMode(id);
  const plain: PracticeMode = isTimed(id) ? 'timer' : 'tap';
  return best === plain ? [best] : [best, plain];
}

export function modeOf(id: string, choice: Choice): PracticeMode {
  const all = modesFor(id);
  return choice.mode && all.includes(choice.mode) ? choice.mode : all[0]!;
}

/** Held one-sided exercises do left and then right in every set. */
export function unitsOf(id: string, choice: Choice): Unit[] {
  const two = isTimed(id) && isPerSide(id);
  const units: Unit[] = [];
  for (let set = 1; set <= choice.sets; set++) {
    if (two) {
      units.push({ set, side: 'left', rest: 8 }, { set, side: 'right', rest: choice.rest });
    } else units.push({ set, rest: choice.rest });
  }
  return units;
}

/** "12 Wiederholungen", "45 s", "5:00 min" */
export function amountText(id: string, amount: number): string {
  if (isTimed(id)) return amount >= 120 ? `${clock(amount)} min` : `${amount} ${common.sec}`;
  return `${plural(amount, 'Wiederholung', common.reps)}${isPerSide(id) ? ' je Seite' : ''}`;
}

export const planText = (id: string, choice: Choice) => coach.planLine(choice.sets, amountText(id, choice.amount), choice.rest);

/** Best single set so far: seconds for timed exercises, repetitions otherwise. */
export function personalBest(id: string): number {
  const timed = isTimed(id);
  let best = 0;
  for (const s of appData.value.sets) {
    if (s.exerciseId !== id) continue;
    best = Math.max(best, (timed ? s.seconds : s.reps) ?? 0);
  }
  return best;
}

/** Repetitions as they are stored: per side for one-sided exercises, like in the workout player. */
export const storedReps = (id: string, counted: number) => (isPerSide(id) && !isTimed(id) ? Math.round(counted / 2) : counted);

export interface PracticeLog {
  /** Stores one finished unit and returns the id of the set, or undefined when there was nothing to store. */
  save(result: UnitResult, planned: number): Promise<string | undefined>;
  /** The person corrects the number of the last stored set. */
  correct(setId: string, value: number): Promise<void>;
}

/**
 * Sets are stored one by one, so nothing is lost when the app closes. A workout entry is added once
 * there is a minute of work (below that the XP rules give nothing, and it would only clutter history).
 */
export function createLog(id: string): PracticeLog {
  const sessionId = newId();
  const startedAt = Date.now();
  const setIds: string[] = [];
  let active = 0;
  let linked = false;
  let completedUnits = 0;

  const writeSession = async (completed: boolean) => {
    const weight = profile.value.weightKg ?? DEFAULT_WEIGHT_KG;
    await saveSession({
      id: sessionId,
      day: toDayKey(startedAt),
      startedAt,
      endedAt: Date.now(),
      templateId: `uebung-${id}`,
      title: exerciseName(id),
      activeSeconds: Math.round(active),
      kcal: stepsKcal([{ exerciseId: id, seconds: active }], weight),
      completed,
    });
  };

  return {
    async save(result, planned) {
      const timed = isTimed(id);
      const reps = timed ? 0 : storedReps(id, result.reps);
      const seconds = timed ? Math.round(result.seconds) : 0;
      if (reps <= 0 && seconds < 3) return undefined;
      active += result.activeSeconds;
      completedUnits++;
      const camera = result.source === 'camera';
      const row = await addSet({
        sessionId: linked ? sessionId : undefined,
        day: toDayKey(Date.now()),
        at: Date.now(),
        exerciseId: id,
        reps: timed ? undefined : reps,
        seconds: timed ? seconds : undefined,
        source: result.source,
        quality: result.quality,
        validReps: camera && !timed ? reps : undefined,
        invalidReps: camera && !timed ? result.invalid : undefined,
        bodyLineScore: result.bodyScore,
        minElbowAngle: result.minElbow,
        repTimes: result.repTimes,
        cameraCount: camera && !timed ? storedReps(id, Math.max(0, result.reps - (result.manual ?? 0))) : undefined,
      });
      setIds.push(row.id);
      if (active >= 60) {
        if (!linked) {
          linked = true;
          for (const setId of setIds) await updateSet(setId, { sessionId });
        }
        await writeSession(completedUnits >= planned);
      }
      return row.id;
    },
    async correct(setId, value) {
      await updateSet(setId, isTimed(id) ? { seconds: value } : { reps: value });
    },
  };
}
