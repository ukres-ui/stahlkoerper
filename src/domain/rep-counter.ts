/**
 * Push-up counting state machine (chapter 6.4 and 6.5). Pure: feed it timed measurements,
 * read events. See docs/pose.md for the thresholds.
 */
import { SEEN, type Measurement } from './pose-geometry';
import { clamp, mean, median } from './util';

export interface CounterConfig {
  upAngle: number;
  /** Deepest elbow angle that still counts as a full repetition. */
  depthAngle: number;
  /** Below this angle a movement is treated as an attempt. */
  attemptAngle: number;
  bodyMin: number;
  pikeLimit: number;
  trunkMax: number;
  minRepMs: number;
  /** A repetition shorter than this only gets a hint to slow down. */
  tooFastMs: number;
  maxRepMs: number;
  confirmFrames: number;
  idleEndMs: number;
  leaveEndMs: number;
  warnEveryMs: number;
  /** How long the person may be out of sight before the set counts as interrupted. */
  lostAfterMs: number;
  /** How long the body may leave the push-up position before an attempt is dropped. */
  outOfPositionMs: number;
  readyHoldMs: number;
  autoEnd: boolean;
}

export const DEFAULT_COUNTER: CounterConfig = {
  upAngle: 155,
  depthAngle: 115,
  attemptAngle: 138,
  bodyMin: 160,
  pikeLimit: 165,
  trunkMax: 35,
  minRepMs: 450,
  tooFastMs: 600,
  maxRepMs: 8000,
  confirmFrames: 2,
  idleEndMs: 6000,
  leaveEndMs: 2000,
  warnEveryMs: 4000,
  lostAfterMs: 1500,
  outOfPositionMs: 500,
  readyHoldMs: 1500,
  autoEnd: true,
};

export type CounterState = 'idle' | 'ready' | 'up' | 'descending' | 'bottom' | 'ascending' | 'done';

export type InvalidReason = 'tooShallow' | 'hipLow' | 'hipHigh' | 'notExtended' | 'tooSlow';
export type FormWarning = 'hipLow' | 'hipHigh' | 'goLower' | 'extendArms' | 'tooFast' | 'headDown';

export interface Rep {
  valid: boolean;
  reason?: InvalidReason;
  minElbow: number;
  topElbow: number;
  /** Undefined when the body line could not be seen. */
  bodyAngle?: number;
  quality: number;
  durationMs: number;
  /** Milliseconds since the set started. */
  atMs: number;
  /** Added by the person with the +1 button, not seen by the camera. */
  manual?: boolean;
}

export type CounterEvent =
  | { type: 'ready' }
  | { type: 'repStarted' }
  | { type: 'repCompleted'; rep: Rep; validCount: number }
  | { type: 'warning'; warning: FormWarning }
  | { type: 'lost' }
  | { type: 'found' }
  | { type: 'setEnd'; cause: 'idle' | 'left' };

/** One-Euro filter: little jitter when still, little lag when moving. */
export class OneEuro {
  private value?: number;
  private derivative = 0;
  private time = 0;
  private readonly minCutoff: number;
  private readonly beta: number;

  constructor(minCutoff = 1.8, beta = 0.02) {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }

  private static alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  next(raw: number, t: number): number {
    if (this.value === undefined) {
      this.value = raw;
      this.time = t;
      return raw;
    }
    const dt = Math.max(0.001, (t - this.time) / 1000);
    this.time = t;
    const d = (raw - this.value) / dt;
    this.derivative += OneEuro.alpha(1, dt) * (d - this.derivative);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.derivative);
    this.value += OneEuro.alpha(cutoff, dt) * (raw - this.value);
    return this.value;
  }

  reset() {
    this.value = undefined;
    this.derivative = 0;
  }
}

interface Attempt {
  start: number;
  /** Straightest arm before this repetition. Only for the quality score, counting does not use it. */
  lockout: number;
  min: number;
  top: number;
  bodies: number[];
  offsets: number[];
  reachedBottom: boolean;
  /** Highest elbow angle since turning upwards. */
  peak: number;
}

export function repQuality(minElbow: number, topElbow: number, bodyAngle: number | undefined, durationMs: number, typicalMs?: number): number {
  const depth =
    minElbow <= 85 ? 35 : minElbow <= 100 ? 35 - ((minElbow - 85) / 15) * 7 : Math.max(0, 28 - ((minElbow - 100) / 35) * 28);
  const extension = clamp(15 + ((topElbow - 155) / 10) * 5, 0, 20);
  // Without a view of the body line the points are neither earned nor lost.
  const body =
    bodyAngle === undefined ? 24 : bodyAngle >= 175 ? 30 : bodyAngle >= 160 ? 20 + ((bodyAngle - 160) / 15) * 10 : Math.max(0, 20 - (160 - bodyAngle));
  const tempo = typicalMs
    ? 15 * Math.max(0, 1 - (Math.abs(durationMs - typicalMs) / typicalMs) * 1.5)
    : durationMs >= 1200 && durationMs <= 4500
      ? 15
      : 10;
  return Math.round(clamp(depth + extension + body + tempo, 0, 100));
}

export class RepCounter {
  config: CounterConfig;
  state: CounterState = 'idle';
  readonly reps: Rep[] = [];
  private readonly elbow = new OneEuro(2.2, 0.04);
  private readonly body = new OneEuro(1.2, 0.01);
  private attempt?: Attempt;
  private below = 0;
  private above = 0;
  private bottomFrames = 0;
  private lastTopTime = 0;
  private lastTopAngle = 0;
  private lockout = 0;
  private startedAt = 0;
  private lastActivity = 0;
  private plankSince?: number;
  private plankElbows: number[] = [];
  /** Top angle learned from the plank hold, never higher than the configured one. */
  private adaptedUp?: number;
  private leftSince?: number;
  private missingSince?: number;
  private outSince?: number;
  private lost = false;
  private lastWarning = -Infinity;
  private lastUpdate = 0;
  /** Frames needed to confirm a movement: one when the phone delivers few frames, otherwise two. */
  private need = 2;
  /** Last filtered values for the display. */
  current?: { elbow: number; body: number };

  constructor(config: Partial<CounterConfig> = {}) {
    this.config = { ...DEFAULT_COUNTER, ...config };
  }

  get validCount() {
    return this.reps.filter((r) => r.valid).length;
  }

  /** The person adds a repetition the camera missed. Returns the new count. */
  addManual(t: number): number {
    const typical = median(this.reps.filter((r) => r.valid && !r.manual).map((r) => r.durationMs));
    this.reps.push({
      valid: true,
      manual: true,
      minElbow: Math.round(this.config.depthAngle),
      topElbow: Math.round(this.config.upAngle),
      quality: 60,
      durationMs: Math.round(typical || 1600),
      atMs: Math.round(t - this.startedAt),
    });
    this.lastActivity = t;
    return this.validCount;
  }

  /** Takes the last counted repetition back (a wrong count or a mistaken +1). Returns the new count. */
  removeLast(): number {
    for (let i = this.reps.length - 1; i >= 0; i--) {
      if (this.reps[i]!.valid) {
        this.reps.splice(i, 1);
        break;
      }
    }
    return this.validCount;
  }

  get invalidCount() {
    return this.reps.length - this.validCount;
  }

  get counting() {
    return this.state === 'up' || this.state === 'descending' || this.state === 'bottom' || this.state === 'ascending';
  }

  /** Elbow angle from which the arms count as straight. */
  get upAngle() {
    return this.adaptedUp ?? this.config.upAngle;
  }

  /** Starts counting (after the countdown). */
  begin(t: number) {
    this.state = 'up';
    this.startedAt = t;
    this.lastActivity = t;
    this.lastTopTime = t;
    this.lastTopAngle = this.upAngle + 5;
    this.lockout = 0;
    this.attempt = undefined;
  }

  stop() {
    this.state = 'done';
  }

  update(t: number, m: Measurement | undefined): CounterEvent[] {
    const events: CounterEvent[] = [];
    if (this.state === 'done') return events;
    // A slow phone delivers few frames, and a quick repetition must not fall between them.
    this.need = this.lastUpdate && t - this.lastUpdate > 45 ? 1 : this.config.confirmFrames;
    this.lastUpdate = t;

    if (!m || m.visibility < SEEN) {
      // A few bad frames are normal: only a longer gap counts as out of sight.
      this.missingSince ??= t;
      if (t - this.missingSince >= this.config.lostAfterMs && !this.lost) {
        this.lost = true;
        this.attempt = undefined;
        this.plankSince = undefined;
        this.elbow.reset();
        this.body.reset();
        if (this.counting) this.state = 'up';
        events.push({ type: 'lost' });
      }
      if (this.lost) this.checkSetEnd(t, true, events);
      return events;
    }

    this.missingSince = undefined;
    if (this.lost) {
      this.lost = false;
      events.push({ type: 'found' });
    }

    const elbow = this.elbow.next(m.elbow, t);
    const bodyAngle = this.body.next(m.body, t);
    this.current = { elbow, body: bodyAngle };
    // Without a view of the feet the body axis is only estimated from the hip, so allow a little more.
    const inPosition = m.trunk < this.config.trunkMax + (m.bodyKnown ? 0 : 10);

    if (this.state === 'idle' || this.state === 'ready') {
      this.arm(t, elbow, bodyAngle, inPosition, events);
      return events;
    }

    if (!inPosition) {
      // A moment of wobble or a quick adjustment must not throw the repetition away.
      this.outSince ??= t;
      if (t - this.outSince < this.config.outOfPositionMs) return events;
      this.attempt = undefined;
      this.state = 'up';
      this.checkSetEnd(t, true, events);
      return events;
    }
    this.outSince = undefined;
    this.leftSince = undefined;

    this.watchForm(t, m, bodyAngle, events);
    this.step(t, elbow, bodyAngle, m.hipOffset, m.bodyKnown, events);
    this.checkSetEnd(t, false, events);
    return events;
  }

  private arm(t: number, elbow: number, bodyAngle: number, inPosition: boolean, events: CounterEvent[]) {
    const plank = inPosition && elbow >= this.config.upAngle - 22 && bodyAngle >= this.config.bodyMin - 2;
    if (!plank) {
      this.plankSince = undefined;
      this.plankElbows = [];
      return;
    }
    this.plankSince ??= t;
    if (this.plankElbows.length < 300) this.plankElbows.push(elbow);
    if (this.state === 'idle' && t - this.plankSince >= this.config.readyHoldMs) {
      this.state = 'ready';
      // Whoever holds the plank with arms that look a little bent in the picture is not punished for it:
      // the straight arm of this person sets the top of every repetition.
      this.adaptedUp = clamp(median(this.plankElbows) - 8, 136, this.config.upAngle);
      events.push({ type: 'ready' });
    }
  }

  private warn(t: number, warning: FormWarning, events: CounterEvent[]) {
    if (t - this.lastWarning < this.config.warnEveryMs) return;
    this.lastWarning = t;
    events.push({ type: 'warning', warning });
  }

  private watchForm(t: number, m: Measurement, bodyAngle: number, events: CounterEvent[]) {
    if (!m.bodyKnown) return;
    if (bodyAngle < this.config.bodyMin && m.hipOffset > 0) this.warn(t, 'hipLow', events);
    else if (bodyAngle < this.config.pikeLimit && m.hipOffset < 0) this.warn(t, 'hipHigh', events);
    else if (m.headDrop > 0.35) this.warn(t, 'headDown', events);
  }

  private step(t: number, elbow: number, bodyAngle: number, hipOffset: number, known: boolean, events: CounterEvent[]) {
    const cfg = this.config;
    const up = this.upAngle;
    // Hysteresis: a repetition starts well below the top and is over again a little before the arms are fully straight.
    const start = Math.max(up - 22, cfg.depthAngle + 10);
    const topLevel = Math.max(up - 14, start + 8);
    const atTop = elbow > topLevel;
    this.above = atTop ? this.above + 1 : 0;

    if (this.state === 'up') {
      if (atTop) {
        this.lastTopTime = t;
        this.lastTopAngle = Math.max(elbow, this.lastTopAngle * 0.5 + elbow * 0.5);
        // The average above sinks again on the way down, so the real lockout is kept separately.
        this.lockout = Math.max(this.lockout, elbow);
      } else if (elbow >= start && t - this.lastTopTime > 1000) {
        this.lastTopTime = t;
      }
      this.below = elbow < start ? this.below + 1 : 0;
      if (this.below >= this.need) {
        this.beginAttempt(this.lastTopTime, elbow, this.lastTopAngle, bodyAngle, hipOffset, known);
        events.push({ type: 'repStarted' });
      }
      return;
    }

    const a = this.attempt;
    if (!a) {
      this.state = 'up';
      return;
    }
    if (known) {
      a.bodies.push(bodyAngle);
      a.offsets.push(hipOffset);
    }
    a.min = Math.min(a.min, elbow);

    // One bad frame at the bottom does not undo the frames before it.
    this.bottomFrames = elbow <= cfg.depthAngle ? this.bottomFrames + 1 : elbow > cfg.depthAngle + 8 ? 0 : this.bottomFrames;
    if (this.bottomFrames >= this.need) a.reachedBottom = true;

    if (this.above >= this.need) {
      this.complete(t, elbow, events);
      return;
    }

    if (this.state === 'descending') {
      if (a.reachedBottom) this.state = 'bottom';
      else if (elbow > a.min + 15) {
        this.state = 'ascending';
        a.peak = elbow;
      }
    } else if (this.state === 'bottom') {
      if (elbow > a.min + 15) {
        this.state = 'ascending';
        a.peak = elbow;
      }
    } else {
      a.peak = Math.max(a.peak, elbow);
      if (elbow < a.peak - 20) {
        if (a.peak >= topLevel - 12) {
          // Went down again without straightening the arms.
          this.finish(t, a, a.peak, 'notExtended', events);
          this.warn(t, 'extendArms', events);
          this.beginAttempt(t, elbow, a.peak, bodyAngle, hipOffset, known);
          events.push({ type: 'repStarted' });
        } else {
          this.state = 'descending';
        }
      }
    }
  }

  private beginAttempt(start: number, elbow: number, top: number, bodyAngle: number, hipOffset: number, known: boolean) {
    this.attempt = { start, lockout: this.lockout, min: elbow, top, bodies: known ? [bodyAngle] : [], offsets: known ? [hipOffset] : [], reachedBottom: false, peak: elbow };
    this.state = 'descending';
    this.lockout = 0;
    this.below = 0;
    this.above = 0;
    this.bottomFrames = 0;
  }

  private complete(t: number, elbow: number, events: CounterEvent[]) {
    const a = this.attempt!;
    this.attempt = undefined;
    this.state = 'up';
    this.lastTopTime = t;
    this.lastTopAngle = elbow;
    this.below = 0;
    // A shallow dip is not an attempt, and a very fast one is camera jitter.
    if (a.min >= this.config.attemptAngle || t - a.start < this.config.minRepMs) return;
    this.finish(t, a, Math.max(elbow, a.top), undefined, events);
  }

  private finish(t: number, a: Attempt, top: number, forced: InvalidReason | undefined, events: CounterEvent[]) {
    const cfg = this.config;
    const duration = t - a.start;
    // Judged only when the body line was seen for a few frames.
    const bodyAngle = a.bodies.length >= 3 ? mean(a.bodies) : undefined;
    const offset = a.offsets.length ? mean(a.offsets) : 0;
    let reason = forced;
    if (!reason) {
      if (!a.reachedBottom) reason = 'tooShallow';
      else if (bodyAngle !== undefined && bodyAngle < cfg.bodyMin) reason = offset >= 0 ? 'hipLow' : 'hipHigh';
      else if (duration > cfg.maxRepMs) reason = 'tooSlow';
    }
    const typical = median(this.reps.filter((r) => r.valid).map((r) => r.durationMs));
    const rep: Rep = {
      valid: !reason,
      reason,
      minElbow: Math.round(a.min),
      topElbow: Math.round(top),
      bodyAngle: bodyAngle === undefined ? undefined : Math.round(bodyAngle),
      quality: repQuality(a.min, forced ? top : Math.max(top, a.lockout), bodyAngle, duration, typical || undefined),
      durationMs: Math.round(duration),
      atMs: Math.round(t - this.startedAt),
    };
    this.reps.push(rep);
    this.lastActivity = t;
    events.push({ type: 'repCompleted', rep, validCount: this.validCount });
    if (a.min > cfg.depthAngle + 10 && !forced) this.warn(t, 'goLower', events);
    else if (duration < cfg.tooFastMs) this.warn(t, 'tooFast', events);
  }

  private checkSetEnd(t: number, outOfPosition: boolean, events: CounterEvent[]) {
    if (!this.config.autoEnd || !this.counting || !this.reps.length) return;
    if (outOfPosition) {
      this.leftSince ??= t;
      if (t - this.leftSince >= this.config.leaveEndMs) {
        this.state = 'done';
        events.push({ type: 'setEnd', cause: 'left' });
      }
    } else if (this.state === 'up' && t - this.lastActivity >= this.config.idleEndMs) {
      this.state = 'done';
      events.push({ type: 'setEnd', cause: 'idle' });
    }
  }
}

export interface SetSummary {
  valid: number;
  /** Of `valid`, how many the person added by hand. */
  manual: number;
  invalid: number;
  quality: number;
  minElbow?: number;
  bodyScore?: number;
  repTimes: number[];
  commonReason?: InvalidReason;
}

export function summarize(reps: Rep[]): SetSummary {
  const valid = reps.filter((r) => r.valid);
  // Quality and angles describe what the camera saw, so hand-added repetitions stay out of them.
  const seen = valid.filter((r) => !r.manual);
  const reasons = new Map<InvalidReason, number>();
  for (const r of reps) if (r.reason) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
  const commonReason = [...reasons.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return {
    valid: valid.length,
    manual: valid.length - seen.length,
    invalid: reps.length - valid.length,
    quality: seen.length ? Math.round(mean(seen.map((r) => r.quality))) : 0,
    minElbow: reps.some((r) => !r.manual) ? Math.min(...reps.filter((r) => !r.manual).map((r) => r.minElbow)) : undefined,
    bodyScore: seen.some((r) => r.bodyAngle !== undefined)
      ? Math.round(mean(seen.flatMap((r) => (r.bodyAngle === undefined ? [] : [r.bodyAngle]))))
      : undefined,
    repTimes: valid.map((r) => r.atMs),
    commonReason,
  };
}

/** Suggested thresholds from a few calibration repetitions. */
export function calibrate(reps: { minElbow: number; topElbow: number }[]): { upAngle: number; depthAngle: number } | undefined {
  if (reps.length < 3) return undefined;
  return {
    upAngle: Math.round(clamp(median(reps.map((r) => r.topElbow)) - 8, 145, 165)),
    depthAngle: Math.round(clamp(median(reps.map((r) => r.minElbow)) + 10, 100, 128)),
  };
}
