/**
 * Description of one exercise for the generic camera tracker, and the profile derived from it.
 * A spec only names what to look at; the numbers (where the movement starts and ends, how upright
 * the body is) come from the key poses of the exercise figure, see derive.ts.
 */
import type { Combine, MetricId, MetricRef } from './body';

/** Keys of the live hints. The German sentences live in i18n/coach.de.ts. */
export type HintKey =
  | 'position'
  | 'deeper'
  | 'higher'
  | 'hipUp'
  | 'hipDown'
  | 'straight'
  | 'elbowsUnder'
  | 'chestUp'
  | 'armsUp'
  | 'legsUp'
  | 'kneeHigher'
  | 'pressUp'
  | 'pullHigher'
  | 'extend'
  | 'allDown'
  | 'lower'
  | 'notSoDeep'
  | 'backWall'
  | 'liftMore'
  | 'legsLong'
  | 'spread';

export type CameraView = 'side' | 'front';

export interface FormRule extends MetricRef {
  /** Good value. Taken from the figure when omitted. */
  center?: number;
  /** Allowed distance below and above the centre. An omitted side has no limit. */
  minus?: number;
  plus?: number;
  /** Hints when the value is below or above the allowed range. */
  below?: HintKey;
  above?: HintKey;
  /** Width of the warning zone inside the limits (amber light, the count goes on). */
  soft?: number;
  /** Repetitions only: judge everywhere, only at the far end of the movement, or only at its start. */
  when?: 'always' | 'peak' | 'rest';
}

export interface TrackSpec {
  kind: 'reps' | 'hold';
  /** Where the phone should stand. */
  view: CameraView;
  /** Repetitions: the measure that swings between start and end of one repetition. */
  lead?: MetricRef;
  /** Share of the way from start to end that counts as a full repetition, and where it is over again. */
  depth?: number;
  back?: number;
  /** Start value of the lead measure: the first key pose (default), or the lowest or highest value of the cycle. */
  restAt?: 'first' | 'min' | 'max';
  /** Hint after a movement that turned around too early. */
  shallow?: HintKey;
  rules?: FormRule[];
  /** A faster repetition is camera jitter. */
  minRepMs?: number;
  /** Allowed steepness of the trunk, when the range of the figure plus tolerance does not fit. */
  posture?: [number, number];
}

export interface ResolvedRule extends MetricRef {
  min: number;
  max: number;
  below?: HintKey;
  above?: HintKey;
  soft: number;
  when: 'always' | 'peak' | 'rest';
}

export interface TrackProfile {
  kind: 'reps' | 'hold';
  view: CameraView;
  lead?: MetricRef;
  /** Lead value at the start and at the far end of a repetition. */
  rest: number;
  peak: number;
  /** The lead swings to both sides of the start (alternating legs): every swing counts. */
  alternating: boolean;
  depth: number;
  back: number;
  shallow?: HintKey;
  rules: ResolvedRule[];
  minRepMs: number;
  /** Trunk steepness that still counts as "in position". */
  posture: [number, number];
}

export type { Combine, MetricId, MetricRef };
