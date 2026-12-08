/** Interval timers and the nine week "learn to run" program (chapter 7.4 and 7.5). */

export type SegmentKind = 'warmup' | 'work' | 'rest' | 'cooldown';

export interface Segment {
  kind: SegmentKind;
  seconds: number;
  /** Spoken and shown activity, e.g. run or walk. */
  activity: 'run' | 'walk' | 'go' | 'rest' | 'rope';
  round?: number;
  rounds?: number;
}

export interface TimerPlan {
  id: string;
  segments: Segment[];
}

export interface SimpleTimer {
  warmupSec: number;
  workSec: number;
  restSec: number;
  rounds: number;
  cooldownSec: number;
}

export const PRESETS: Record<'tabata' | 'hiit4020' | 'rope6030' | 'beginner', SimpleTimer> = {
  tabata: { warmupSec: 120, workSec: 20, restSec: 10, rounds: 8, cooldownSec: 60 },
  hiit4020: { warmupSec: 120, workSec: 40, restSec: 20, rounds: 12, cooldownSec: 60 },
  rope6030: { warmupSec: 60, workSec: 60, restSec: 30, rounds: 8, cooldownSec: 60 },
  beginner: { warmupSec: 300, workSec: 60, restSec: 90, rounds: 8, cooldownSec: 300 },
};

export function simpleTimer(id: string, t: SimpleTimer, work: Segment['activity'] = 'go', rest: Segment['activity'] = 'rest'): TimerPlan {
  const segments: Segment[] = [];
  if (t.warmupSec > 0) segments.push({ kind: 'warmup', seconds: t.warmupSec, activity: 'walk' });
  for (let i = 1; i <= t.rounds; i++) {
    segments.push({ kind: 'work', seconds: t.workSec, activity: work, round: i, rounds: t.rounds });
    if (i < t.rounds && t.restSec > 0) segments.push({ kind: 'rest', seconds: t.restSec, activity: rest, round: i, rounds: t.rounds });
  }
  if (t.cooldownSec > 0) segments.push({ kind: 'cooldown', seconds: t.cooldownSec, activity: 'walk' });
  return { id, segments };
}

export function pyramidTimer(): TimerPlan {
  const steps = [30, 45, 60, 45, 30];
  const segments: Segment[] = [{ kind: 'warmup', seconds: 120, activity: 'walk' }];
  steps.forEach((s, i) => {
    segments.push({ kind: 'work', seconds: s, activity: 'go', round: i + 1, rounds: steps.length });
    if (i < steps.length - 1) segments.push({ kind: 'rest', seconds: Math.round(s / 2), activity: 'rest' });
  });
  segments.push({ kind: 'cooldown', seconds: 60, activity: 'walk' });
  return { id: 'pyramid', segments };
}

/** Run and walk blocks in seconds for weeks one to nine. */
const LEARN_RUN: [run: number, walk: number][][] = [
  Array.from({ length: 8 }, () => [60, 90] as [number, number]),
  Array.from({ length: 6 }, () => [90, 120] as [number, number]),
  [
    [90, 90],
    [180, 180],
    [90, 90],
    [180, 180],
  ],
  [
    [180, 90],
    [300, 150],
    [180, 90],
    [300, 0],
  ],
  [
    [480, 120],
    [480, 120],
    [480, 0],
  ],
  [
    [600, 90],
    [900, 0],
  ],
  [[1500, 0]],
  [[1680, 0]],
  [[1800, 0]],
];

export const LEARN_RUN_WEEKS = LEARN_RUN.length;
export const LEARN_RUN_SESSIONS = 3;

export function learnRun(week: number): TimerPlan {
  const blocks = LEARN_RUN[Math.min(LEARN_RUN.length, Math.max(1, week)) - 1]!;
  const segments: Segment[] = [{ kind: 'warmup', seconds: 300, activity: 'walk' }];
  blocks.forEach(([run, walk], i) => {
    segments.push({ kind: 'work', seconds: run, activity: 'run', round: i + 1, rounds: blocks.length });
    if (walk > 0) segments.push({ kind: 'rest', seconds: walk, activity: 'walk', round: i + 1, rounds: blocks.length });
  });
  segments.push({ kind: 'cooldown', seconds: 300, activity: 'walk' });
  return { id: `learn-run-${week}`, segments };
}

export const totalSeconds = (plan: TimerPlan) => plan.segments.reduce((a, s) => a + s.seconds, 0);

export interface TimerPosition {
  index: number;
  /** Seconds left in the current segment. */
  left: number;
  elapsed: number;
  done: boolean;
}

export function positionAt(plan: TimerPlan, elapsedSec: number): TimerPosition {
  let start = 0;
  for (let index = 0; index < plan.segments.length; index++) {
    const seg = plan.segments[index]!;
    if (elapsedSec < start + seg.seconds) return { index, left: start + seg.seconds - elapsedSec, elapsed: elapsedSec, done: false };
    start += seg.seconds;
  }
  return { index: plan.segments.length - 1, left: 0, elapsed: start, done: true };
}
