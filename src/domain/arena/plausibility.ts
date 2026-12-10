/**
 * Plausibility check for reported repetitions. Self-contained on purpose (no imports, no browser or Node APIs):
 * the server can bundle or copy this file as it is and judge what a client claims.
 *
 * All times are milliseconds since the start signal of the duel.
 */

export interface PlausibilityLimits {
  /** Shortest time between two real repetitions. The strict counter itself drops everything under 450 ms. */
  minGapMs: number;
  /** Most repetitions inside any window of `windowMs`. */
  maxPerWindow: number;
  windowMs: number;
  /** Most repetitions in any full minute. */
  maxPerMinute: number;
  /** Clock tolerance for the end of the duel (network delay, rounding). */
  slackMs: number;
  /** Most Bravo extras, and the spacing they must keep. */
  bravoCap: number;
  bravoEveryReps: number;
  bravoMinGapMs: number;
  /** At least this many repetitions before even spacing looks machine made. */
  robotMinReps: number;
  /** Standard deviation of the gaps below this is not human. */
  robotMaxSpreadMs: number;
}

export const PLAUSIBILITY: PlausibilityLimits = {
  minGapMs: 420,
  maxPerWindow: 19,
  windowMs: 10_000,
  maxPerMinute: 100,
  slackMs: 1500,
  bravoCap: 6,
  bravoEveryReps: 5,
  bravoMinGapMs: 8000,
  robotMinReps: 12,
  robotMaxSpreadMs: 12,
};

export type PlausibilityIssue =
  | 'notANumber'
  | 'countMismatch'
  | 'notInOrder'
  | 'beforeStart'
  | 'afterEnd'
  | 'tooFast'
  | 'tooManyInWindow'
  | 'tooManyPerMinute'
  | 'bravoTooMany'
  | 'bravoTooClose'
  | 'bravoUnknownRep'
  | 'tooRegular'
  | 'jump'
  | 'wentBackwards';

export interface PlausibilityReport {
  ok: boolean;
  issues: PlausibilityIssue[];
}

export interface RunClaim {
  /** Time of every counted repetition. */
  repTimes: readonly number[];
  /** Claimed number of real repetitions (without Bravo extras). */
  reps: number;
  /** Times of the repetitions that earned a Bravo extra. */
  bravoTimes?: readonly number[];
  /** Length of the duel. */
  durationMs: number;
}

const report = (issues: Set<PlausibilityIssue>): PlausibilityReport => ({ ok: issues.size === 0, issues: [...issues] });

/** Most repetitions that fit into a time span at all. */
export const maxRepsIn = (ms: number, limits: PlausibilityLimits = PLAUSIBILITY) => Math.max(0, Math.floor(ms / limits.minGapMs) + 1);

/** Checks a whole run after the duel. */
export function checkRun(claim: RunClaim, limits: PlausibilityLimits = PLAUSIBILITY): PlausibilityReport {
  const issues = new Set<PlausibilityIssue>();
  const times = claim.repTimes;
  const numbers = [claim.reps, claim.durationMs, ...times, ...(claim.bravoTimes ?? [])];
  if (numbers.some((n) => typeof n !== 'number' || !Number.isFinite(n))) return report(new Set<PlausibilityIssue>(['notANumber']));
  if (times.length !== claim.reps) issues.add('countMismatch');

  for (let i = 0; i < times.length; i++) {
    const t = times[i]!;
    if (t < 0) issues.add('beforeStart');
    if (t > claim.durationMs + limits.slackMs) issues.add('afterEnd');
    if (i === 0) continue;
    const gap = t - times[i - 1]!;
    if (gap < 0) issues.add('notInOrder');
    else if (gap < limits.minGapMs) issues.add('tooFast');
  }

  // Sliding windows: the number of repetitions that start inside [t, t + window).
  let short = 0;
  let minute = 0;
  for (let i = 0; i < times.length; i++) {
    while (times[i]! - times[short]! >= limits.windowMs) short++;
    while (times[i]! - times[minute]! >= 60_000) minute++;
    if (i - short + 1 > limits.maxPerWindow) issues.add('tooManyInWindow');
    if (i - minute + 1 > limits.maxPerMinute) issues.add('tooManyPerMinute');
  }

  const bravo = claim.bravoTimes ?? [];
  if (bravo.length > limits.bravoCap || bravo.length > Math.floor(times.length / limits.bravoEveryReps)) issues.add('bravoTooMany');
  for (let i = 0; i < bravo.length; i++) {
    if (!times.includes(bravo[i]!)) issues.add('bravoUnknownRep');
    if (i > 0 && bravo[i]! - bravo[i - 1]! < limits.bravoMinGapMs) issues.add('bravoTooClose');
  }

  if (times.length >= limits.robotMinReps) {
    const gaps = times.slice(1).map((t, i) => t - times[i]!);
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const spread = Math.sqrt(gaps.reduce((a, g) => a + (g - avg) ** 2, 0) / gaps.length);
    if (spread < limits.robotMaxSpreadMs) issues.add('tooRegular');
  }
  return report(issues);
}

export interface ProgressPoint {
  /** Milliseconds since the start. */
  tMs: number;
  /** Score reported at that time (repetitions plus Bravo extras). */
  score: number;
}

/**
 * Checks one live update against the one before: the score never falls and never jumps by more than fits into
 * the time between the two messages (plus one Bravo extra).
 */
export function checkProgress(previous: ProgressPoint, next: ProgressPoint, limits: PlausibilityLimits = PLAUSIBILITY): PlausibilityReport {
  const issues = new Set<PlausibilityIssue>();
  if (![previous.tMs, previous.score, next.tMs, next.score].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return report(new Set<PlausibilityIssue>(['notANumber']));
  }
  if (next.tMs < previous.tMs) issues.add('notInOrder');
  if (next.score < previous.score) issues.add('wentBackwards');
  const gained = next.score - previous.score;
  // One repetition may have been "in the air" at the last message, and one extra may come from a Bravo.
  const possible = Math.floor(Math.max(0, next.tMs - previous.tMs) / limits.minGapMs) + 2;
  if (gained > possible) issues.add('jump');
  return report(issues);
}

/** Checks a final score against the length of the duel alone, for when no times were sent. */
export function checkTotal(score: number, durationMs: number, limits: PlausibilityLimits = PLAUSIBILITY): PlausibilityReport {
  const issues = new Set<PlausibilityIssue>();
  if (!Number.isFinite(score) || !Number.isFinite(durationMs)) return report(new Set<PlausibilityIssue>(['notANumber']));
  if (score < 0) issues.add('wentBackwards');
  const minutes = Math.max(durationMs + limits.slackMs, limits.windowMs) / 60_000;
  if (score > Math.ceil(minutes * limits.maxPerMinute) + limits.bravoCap) issues.add('tooManyPerMinute');
  return report(issues);
}
