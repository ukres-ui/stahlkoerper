/**
 * The Bravo rule: a very clean repetition earns praise and one extra repetition. Defined on exactly the values
 * the camera counter measures per repetition (rep-counter.ts `Rep`): depth (lowest elbow angle), lockout (top
 * elbow angle), body line (mean hip angle) and tempo (duration against the own typical duration).
 */

/** The part of a counted repetition the rule looks at. `Rep` from the counter fits as it is. */
export interface BravoRep {
  valid: boolean;
  /** Lowest elbow angle in degrees. */
  minElbow: number;
  /** Elbow angle at the top. */
  topElbow: number;
  /** Mean hip angle, 180 is a straight body. Undefined when the body line could not be seen. */
  bodyAngle?: number;
  durationMs: number;
  /** Milliseconds since the start. */
  atMs: number;
  manual?: boolean;
}

export interface BravoRules {
  /** Deep: the elbow angle must go at least this low. */
  maxMinElbow: number;
  /** Arms straight at the top. */
  minTopElbow: number;
  /** Straight body line. The line must have been seen: no view, no Bravo. */
  minBodyAngle: number;
  /** Even tempo: the duration may differ from the own median by this share. */
  tempoTolerance: number;
  /** Rushed or frozen repetitions are never "very clean". */
  minDurationMs: number;
  maxDurationMs: number;
  /** Earlier valid repetitions needed before the tempo can be judged. */
  minHistory: number;
  /** At the earliest every n-th repetition. */
  everyReps: number;
  /** And at least this much time between two extras. */
  minGapMs: number;
  /** Most extras per duel. */
  cap: number;
}

export const BRAVO_RULES: BravoRules = {
  maxMinElbow: 90,
  minTopElbow: 152,
  minBodyAngle: 172,
  tempoTolerance: 0.25,
  minDurationMs: 900,
  maxDurationMs: 4500,
  minHistory: 2,
  everyReps: 5,
  minGapMs: 8000,
  cap: 4,
};

export type BravoMiss = 'invalid' | 'depth' | 'lockout' | 'bodyLine' | 'bodyUnseen' | 'tempo' | 'history';

const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

/** Why a repetition is not "very clean"; an empty list means it is. Ignores spacing and cap. */
export function cleanMisses(rep: BravoRep, earlierDurations: readonly number[], rules: BravoRules = BRAVO_RULES): BravoMiss[] {
  const misses: BravoMiss[] = [];
  if (!rep.valid || rep.manual) return ['invalid'];
  if (rep.minElbow > rules.maxMinElbow) misses.push('depth');
  if (rep.topElbow < rules.minTopElbow) misses.push('lockout');
  if (rep.bodyAngle === undefined) misses.push('bodyUnseen');
  else if (rep.bodyAngle < rules.minBodyAngle) misses.push('bodyLine');
  if (earlierDurations.length < rules.minHistory) misses.push('history');
  else {
    const typical = median([...earlierDurations]);
    const off = typical > 0 ? Math.abs(rep.durationMs - typical) / typical : 1;
    if (off > rules.tempoTolerance || rep.durationMs < rules.minDurationMs || rep.durationMs > rules.maxDurationMs) misses.push('tempo');
  }
  return misses;
}

/**
 * A good repetition for the boss fights ("Glut" phases): deep and straight, without the tempo and history demands
 * of a Bravo, and without spacing. An unseen body line is accepted here.
 */
export function isCleanRep(rep: BravoRep, rules: BravoRules = BRAVO_RULES): boolean {
  if (!rep.valid || rep.manual) return false;
  return rep.minElbow <= rules.maxMinElbow + 5 && rep.topElbow >= rules.minTopElbow - 4 && (rep.bodyAngle === undefined || rep.bodyAngle >= rules.minBodyAngle - 4);
}

export interface BravoState {
  /** Valid repetitions seen so far. */
  validCount: number;
  /** Durations of the valid repetitions, for the tempo. */
  durations: readonly number[];
  bonuses: number;
  /** `validCount` at the last extra. */
  lastBonusRep?: number;
  lastBonusAtMs?: number;
}

export const newBravoState = (): BravoState => ({ validCount: 0, durations: [], bonuses: 0 });

export interface BravoVerdict {
  /** This repetition earns the extra. */
  bravo: boolean;
  /** Very clean on its own (it may still earn nothing because of spacing or cap). */
  clean: boolean;
  misses: BravoMiss[];
  state: BravoState;
}

/** Judges one counted repetition, in order. Returns the new state; invalid repetitions change nothing. */
export function judgeBravo(state: BravoState, rep: BravoRep, rules: BravoRules = BRAVO_RULES): BravoVerdict {
  if (!rep.valid) return { bravo: false, clean: false, misses: ['invalid'], state };
  const misses = cleanMisses(rep, state.durations, rules);
  const clean = misses.length === 0;
  const validCount = state.validCount + 1;
  const spaced =
    validCount >= rules.everyReps &&
    (state.lastBonusRep === undefined || validCount - state.lastBonusRep >= rules.everyReps) &&
    (state.lastBonusAtMs === undefined || rep.atMs - state.lastBonusAtMs >= rules.minGapMs);
  const bravo = clean && spaced && state.bonuses < rules.cap;
  const next: BravoState = {
    validCount,
    // Hand-added repetitions carry no measured tempo.
    durations: rep.manual ? state.durations : [...state.durations, rep.durationMs],
    bonuses: state.bonuses + (bravo ? 1 : 0),
    lastBonusRep: bravo ? validCount : state.lastBonusRep,
    lastBonusAtMs: bravo ? rep.atMs : state.lastBonusAtMs,
  };
  return { bravo, clean, misses, state: next };
}

/** Rules with the cap of a format (formats.ts `bravoCap`). */
export const bravoRulesFor = (cap: number): BravoRules => ({ ...BRAVO_RULES, cap });
