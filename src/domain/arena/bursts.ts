/**
 * The push-ups of a duel or a boss fight are real push-ups and go into the training history. A duel with pauses
 * is not one long set though: storing it as one would fake a record and make the plan too hard. So the
 * repetitions are cut into the sets they really were, at every pause.
 */

export interface Burst {
  /** Start and end in milliseconds since the start of the duel. */
  startMs: number;
  endMs: number;
  reps: number;
  /** Repetition times relative to the start of the burst. */
  repTimes: number[];
}

/** A gap longer than this ends a set: nobody rests that long inside one. */
export const BURST_GAP_MS = 4000;

export function splitBursts(repTimes: readonly number[], gapMs = BURST_GAP_MS): Burst[] {
  const times = [...repTimes].filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  const bursts: Burst[] = [];
  let current: number[] = [];
  const close = () => {
    if (!current.length) return;
    const first = current[0]!;
    // The first repetition itself took time; about two seconds is a fair guess for the start of the set.
    const startMs = Math.max(0, first - 2000, bursts.length ? bursts[bursts.length - 1]!.endMs : 0);
    bursts.push({ startMs, endMs: current[current.length - 1]!, reps: current.length, repTimes: current.map((t) => Math.round(t - startMs)) });
    current = [];
  };
  for (const t of times) {
    if (current.length && t - current[current.length - 1]! > gapMs) close();
    current.push(t);
  }
  close();
  return bursts;
}
