/**
 * Generic exercise tracker: counts repetitions of any exercise from one swinging measure, or runs a
 * hold clock that only advances while the form rules are met. Pure: feed it timed landmarks, read
 * events and the public state. The push-up counter (rep-counter.ts) stays its own, more detailed machine.
 */
import { SideSelector, type Landmark } from '../pose-geometry';
import { OneEuro } from '../rep-counter';
import { clamp, mean, median } from '../util';
import { bodyFromLandmarks, readMetric, type Body, type Half } from './body';
import type { HintKey, TrackProfile } from './spec';

export interface TrackerConfig {
  confirmFrames: number;
  /** Out of sight for this long: the set counts as interrupted. */
  lostAfterMs: number;
  /** Out of the exercise position for this long: a started repetition is dropped. */
  outOfPostureMs: number;
  /** Standing still in the start position this long means ready. */
  readyHoldMs: number;
  /** A form mistake must last this long before it is mentioned. */
  ruleHoldMs: number;
  hintEveryMs: number;
  /** Hold clock: good form for this long starts it, bad form for this long stops it. */
  holdOnMs: number;
  holdOffMs: number;
  /** Nothing happening for this long after some work ends the set. 0 switches this off. */
  idleEndMs: number;
}

export const DEFAULT_TRACKER: TrackerConfig = {
  confirmFrames: 2,
  lostAfterMs: 1200,
  outOfPostureMs: 600,
  readyHoldMs: 1000,
  ruleHoldMs: 350,
  hintEveryMs: 3500,
  holdOnMs: 300,
  holdOffMs: 450,
  idleEndMs: 7000,
};

/** Traffic light of the form: off while nobody is in position. */
export type Light = 'off' | 'good' | 'warn' | 'bad';

export interface TrackedRep {
  /** Milliseconds since the set started. */
  atMs: number;
  durationMs: number;
  /** How far the movement went, 1 = as far as the figure. */
  reach: number;
  quality: number;
  /** A form rule was broken during this repetition. */
  flawed: boolean;
  manual?: boolean;
}

export type TrackEvent =
  | { type: 'ready' }
  | { type: 'repStarted' }
  | { type: 'rep'; count: number; rep: TrackedRep }
  | { type: 'shallow'; hint?: HintKey }
  | { type: 'hint'; hint: HintKey; level: 'warn' | 'bad' }
  | { type: 'holdOn' }
  | { type: 'holdOff'; hint?: HintKey }
  | { type: 'lost' }
  | { type: 'found' }
  | { type: 'setEnd' };

export interface TrackSummary {
  kind: 'reps' | 'hold';
  reps: number;
  manual: number;
  shallow: number;
  quality: number;
  repTimes: number[];
  /** Hold: time in good form, and the longest stretch without a break. */
  holdMs: number;
  bestStreakMs: number;
  /** Share of the time in position that the form was not bad, 0..100. */
  formScore: number;
  /** Hints given, most frequent first. */
  hints: { hint: HintKey; count: number }[];
}

interface Attempt {
  start: number;
  max: number;
  flawed: boolean;
}

/** A movement that went at least this far and still fell short was a real try, not fidgeting. */
const ATTEMPT = 0.45;
/** A side hidden for longer than this is taken as hidden for good: the seen side stands in. */
const SIDE_GONE_MS = 600;

interface Verdict {
  level: 'good' | 'warn' | 'bad';
  hint?: HintKey;
}

export class ExerciseTracker {
  readonly profile: TrackProfile;
  config: TrackerConfig;
  phase: 'arming' | 'active' | 'done' = 'arming';
  readonly reps: TrackedRep[] = [];
  shallow = 0;
  holdMs = 0;
  streakMs = 0;
  bestStreakMs = 0;
  /** The hold clock is running right now. */
  holding = false;
  light: Light = 'off';
  /** What to tell the person right now, if anything. */
  hint?: HintKey;
  /** Position inside the repetition: 0 = start, 1 = as far as the figure goes. */
  progress = 0;
  visible = false;
  inPosture = false;
  ready = false;
  near: Half = 'R';

  private readonly sides = new SideSelector();
  private readonly filter = new OneEuro(2.4, 0.05);
  private readonly ruleValues: (number | undefined)[] = [];
  private readonly hintCounts = new Map<HintKey, number>();
  private window: { t: number; v: number }[] = [];
  private offset = 0;
  private attempt?: Attempt;
  private above = 0;
  private below = 0;
  private lastRestAt = 0;
  private lastStrictAt = -Infinity;
  private recent: number[] = [];
  /** Alternating legs: which side the running swing is on, how far it went, whether it was counted. */
  private swingSign = 0;
  private swingMax = 0;
  private swingRep?: TrackedRep;
  private swingFlawed = false;
  private armed = true;
  private lastSign = 0;
  private lastCountAt = 0;
  private startedAt = 0;
  private lastActivity = 0;
  private lastUpdate = 0;
  private missingSince?: number;
  private outSince?: number;
  private lost = false;
  private violatedSince?: number;
  private violatedHint?: HintKey;
  private lastHintAt = -Infinity;
  private lastHint?: HintKey;
  private goodSince?: number;
  private badSince?: number;
  private readySaid = false;
  private framesInPosture = 0;
  private framesBad = 0;

  constructor(profile: TrackProfile, config: Partial<TrackerConfig> = {}) {
    this.profile = profile;
    this.config = { ...DEFAULT_TRACKER, ...config };
  }

  get count() {
    return this.reps.length;
  }

  /** Starts counting or the hold clock (after the countdown). */
  begin(t: number) {
    this.phase = 'active';
    this.startedAt = t;
    this.lastActivity = t;
    this.lastRestAt = t;
    this.lastCountAt = t;
    this.attempt = undefined;
    this.above = 0;
    this.below = 0;
    this.swingSign = 0;
    this.swingMax = 0;
    this.swingRep = undefined;
    this.armed = true;
    this.lastSign = 0;
    this.goodSince = undefined;
  }

  stop() {
    this.phase = 'done';
    this.holding = false;
  }

  /** The person adds a repetition the camera missed. */
  addManual(t: number): number {
    const typical = median(this.reps.filter((r) => !r.manual).map((r) => r.durationMs));
    this.reps.push({ atMs: Math.round(t - this.startedAt), durationMs: Math.round(typical || 2000), reach: 1, quality: 60, flawed: false, manual: true });
    this.lastActivity = t;
    return this.count;
  }

  removeLast(): number {
    this.reps.pop();
    return this.count;
  }

  update(t: number, lm: Landmark[] | undefined, width: number, height: number): TrackEvent[] {
    const events: TrackEvent[] = [];
    if (this.phase === 'done') return events;
    const dt = this.lastUpdate ? t - this.lastUpdate : 33;
    // A slow phone delivers few frames, and a quick repetition must not fall between them.
    const need = this.lastUpdate && dt > 45 ? 1 : this.config.confirmFrames;
    this.lastUpdate = t;

    const p = this.profile;
    const body = bodyFromLandmarks(lm, width, height);
    if (body && lm) this.near = this.sides.pick(lm, t) === 'left' ? 'L' : 'R';
    const trunk = body ? readMetric(body, { metric: 'trunk' }, this.near) : undefined;
    const lead = body && p.lead ? this.readLead(body, t) : undefined;
    // A hold can be judged as soon as one of its rules can be read.
    const judgeable = p.kind === 'hold' && !!body && (!p.rules.length || p.rules.some((rule) => readMetric(body, rule, this.near) !== undefined));

    if (!body || trunk === undefined || (p.kind === 'reps' ? lead === undefined : !judgeable)) {
      this.missing(t, dt, events);
      return events;
    }
    this.missingSince = undefined;
    this.visible = true;
    if (this.lost) {
      this.lost = false;
      events.push({ type: 'found' });
    }

    const inRange = trunk >= p.posture[0] && trunk <= p.posture[1];
    if (inRange) {
      this.outSince = undefined;
      this.inPosture = true;
    } else {
      // A moment of wobble must not throw a repetition away.
      this.outSince ??= t;
      if (t - this.outSince >= this.config.outOfPostureMs) this.inPosture = false;
    }

    if (p.kind === 'reps') this.updateReps(t, dt, need, body, lead!, inRange, events);
    else this.updateHold(t, dt, body, inRange, events);
    return events;
  }

  /**
   * One-sided movements (a one-armed row, a pistol squat) jump when a flickering joint makes the other
   * side stand in for a frame, so such frames are skipped. Only a side that stays hidden is replaced.
   */
  private readLead(body: Body, t: number): number | undefined {
    const lead = this.profile.lead!;
    const strict = readMetric(body, lead, this.near, true);
    if (strict !== undefined) {
      this.lastStrictAt = t;
      return strict;
    }
    return t - this.lastStrictAt > SIDE_GONE_MS ? readMetric(body, lead, this.near) : undefined;
  }

  private missing(t: number, dt: number, events: TrackEvent[]) {
    this.missingSince ??= t;
    const gone = t - this.missingSince;
    // A few bad frames are normal: the hold clock bridges them, a repetition survives them.
    if (this.holding && gone < 300) this.addHold(dt);
    else if (this.holding) this.endHold(events);
    if (gone >= this.config.lostAfterMs && !this.lost) {
      this.lost = true;
      this.visible = false;
      this.ready = false;
      this.inPosture = false;
      this.attempt = undefined;
      this.window = [];
      this.filter.reset();
      this.light = 'off';
      this.hint = undefined;
      this.goodSince = undefined;
      events.push({ type: 'lost' });
    }
    this.checkEnd(t, events);
  }

  /* ---------- repetitions ---------- */

  private updateReps(t: number, dt: number, need: number, body: Body, lead: number, inRange: boolean, events: TrackEvent[]) {
    const p = this.profile;
    const range = p.peak - p.rest;
    const value = this.filter.next(lead, t);
    const position = (value - (p.rest + this.offset)) / (range || 1);
    this.progress = clamp(position, 0, 1.2);

    if (this.phase === 'arming') {
      this.arm(t, value, position, range, events);
      this.light = this.inPosture ? 'good' : 'off';
      this.hint = this.inPosture ? undefined : 'position';
      return;
    }

    if (!this.inPosture) {
      this.attempt = undefined;
      this.above = 0;
      this.swingSign = 0;
      this.swingMax = 0;
      this.swingRep = undefined;
      this.light = 'off';
      this.hint = 'position';
      this.checkEnd(t, events);
      return;
    }
    if (!inRange) return;

    const verdict = this.judge(body, dt, position);
    this.framesInPosture++;
    if (verdict.level === 'bad') this.framesBad++;
    this.light = verdict.level;
    this.hint = verdict.level === 'good' ? undefined : verdict.hint;
    if (verdict.level === 'bad') {
      this.swingFlawed = true;
      if (this.attempt) this.attempt.flawed = true;
    }
    this.mention(t, verdict, events);
    if (p.alternating) this.swing(t, need, position, events);
    else this.step(t, need, position, events);
    this.checkEnd(t, events);
  }

  private arm(t: number, value: number, position: number, range: number, events: TrackEvent[]) {
    this.window.push({ t, v: value });
    while (this.window.length && t - this.window[0]!.t > this.config.readyHoldMs) this.window.shift();
    const values = this.window.map((w) => w.v);
    const spanMs = this.window.length ? t - this.window[0]!.t : 0;
    const still = Math.max(...values) - Math.min(...values) < Math.abs(range) * 0.18;
    const ready = this.inPosture && spanMs >= this.config.readyHoldMs * 0.85 && still && Math.abs(position) < 0.42;
    if (ready && !this.ready) {
      // Nobody stands exactly like the figure: the own start position shifts the whole range a little.
      if (!this.profile.alternating) this.offset = clamp(median(values) - this.profile.rest, -Math.abs(range) * 0.3, Math.abs(range) * 0.3);
      if (!this.readySaid) events.push({ type: 'ready' });
      this.readySaid = true;
    }
    this.ready = ready;
  }

  private step(t: number, need: number, position: number, events: TrackEvent[]) {
    const p = this.profile;
    const start = p.back + 0.07;
    if (!this.attempt) {
      if (position <= p.back) this.lastRestAt = t;
      this.above = position > start ? this.above + 1 : 0;
      if (this.above >= need) {
        this.attempt = { start: this.lastRestAt, max: position, flawed: false };
        this.recent = [];
        this.below = 0;
        events.push({ type: 'repStarted' });
      }
      return;
    }
    const a = this.attempt;
    // The middle one of the last three values: a single noisy picture must not make a half movement a full one.
    this.recent.push(position);
    if (this.recent.length > 3) this.recent.shift();
    a.max = Math.max(a.max, this.recent.length === 3 ? median(this.recent) : Math.min(...this.recent));
    this.below = position < p.back ? this.below + 1 : 0;
    if (this.below < need) return;

    this.attempt = undefined;
    this.above = 0;
    this.lastRestAt = t;
    const duration = t - a.start;
    // A very fast dip is camera jitter, a small one is fidgeting.
    if (duration < p.minRepMs) return;
    if (a.max >= p.depth) {
      const rep: TrackedRep = { atMs: Math.round(t - this.startedAt), durationMs: Math.round(duration), reach: Math.min(1.2, a.max), quality: this.quality(a.max, a.flawed), flawed: a.flawed };
      this.reps.push(rep);
      this.lastActivity = t;
      events.push({ type: 'rep', count: this.count, rep });
    } else if (a.max >= ATTEMPT) this.tooShallow(t, events);
  }

  private quality(reach: number, flawed: boolean): number {
    const p = this.profile;
    return Math.round(clamp(55 + 45 * clamp((reach - p.depth) / (1 - p.depth), 0, 1) - (flawed ? 25 : 0), 0, 100));
  }

  private tooShallow(t: number, events: TrackEvent[]) {
    this.shallow++;
    this.lastActivity = t;
    if (this.profile.shallow) this.note(this.profile.shallow);
    events.push({ type: 'shallow', hint: this.profile.shallow });
  }

  /**
   * Alternating legs: the lead swings to one side and then to the other. Every swing that goes far
   * enough counts, whether it comes from the other side or from the start position.
   */
  private swing(t: number, need: number, position: number, events: TrackEvent[]) {
    const p = this.profile;
    const size = Math.abs(position);
    const zone = size < p.back ? 0 : position > 0 ? 1 : -1;
    const endSwing = () => {
      if (!this.swingRep && this.swingMax >= ATTEMPT && this.swingMax < p.depth) this.tooShallow(t, events);
      this.swingMax = 0;
      this.swingRep = undefined;
    };
    if (zone !== 0 && zone !== this.swingSign) {
      if (this.swingSign !== 0) endSwing();
      this.swingSign = zone;
      this.above = 0;
    }
    this.below = zone === 0 ? this.below + 1 : 0;
    if (this.below === need) {
      endSwing();
      this.swingSign = 0;
      this.armed = true;
      this.swingFlawed = false;
    }
    if (zone === 0) return;

    this.swingMax = Math.max(this.swingMax, size);
    if (this.swingRep) {
      // Already counted: the swing may still go further, which makes it a better one.
      this.swingRep.reach = Math.min(1.2, this.swingMax);
      this.swingRep.quality = this.quality(this.swingMax, this.swingRep.flawed || this.swingFlawed);
      return;
    }
    this.above = size >= p.depth ? this.above + 1 : 0;
    if (this.above < need || !(this.armed || zone !== this.lastSign)) return;
    this.armed = false;
    this.lastSign = zone;
    // Faster than a leg can move: the two sides were mixed up for a frame.
    if (t - this.lastCountAt < p.minRepMs && this.count > 0) return;
    const rep: TrackedRep = {
      atMs: Math.round(t - this.startedAt),
      durationMs: Math.round(t - this.lastCountAt),
      reach: Math.min(1.2, size),
      quality: this.quality(size, this.swingFlawed),
      flawed: this.swingFlawed,
    };
    this.swingFlawed = false;
    this.swingRep = rep;
    this.lastCountAt = t;
    this.reps.push(rep);
    this.lastActivity = t;
    events.push({ type: 'rep', count: this.count, rep });
  }

  /* ---------- holding ---------- */

  private updateHold(t: number, dt: number, body: Body, inRange: boolean, events: TrackEvent[]) {
    if (this.phase === 'arming') {
      // Being seen is enough to start: the clock itself waits for good form.
      this.goodSince ??= t;
      if (t - this.goodSince >= this.config.readyHoldMs * 0.6 && !this.readySaid) {
        this.readySaid = true;
        this.ready = true;
        events.push({ type: 'ready' });
      }
      this.light = 'off';
      return;
    }

    const verdict: Verdict = this.inPosture && inRange ? this.judge(body, dt, 1) : { level: 'bad', hint: 'position' };
    const good = verdict.level !== 'bad';
    if (this.inPosture) {
      this.framesInPosture++;
      if (!good) this.framesBad++;
    }
    this.light = !this.inPosture ? 'off' : verdict.level;
    this.hint = verdict.level === 'good' ? undefined : verdict.hint;

    if (good) {
      this.badSince = undefined;
      this.goodSince ??= t;
      if (!this.holding && t - this.goodSince >= this.config.holdOnMs) {
        this.holding = true;
        this.streakMs = 0;
        events.push({ type: 'holdOn' });
      }
    } else {
      this.goodSince = undefined;
      this.badSince ??= t;
      if (this.holding && t - this.badSince >= this.config.holdOffMs) this.endHold(events, verdict.hint);
    }
    if (this.holding) this.addHold(dt);
    if (this.inPosture) this.mention(t, verdict, events);
    this.checkEnd(t, events);
  }

  private addHold(dt: number) {
    // A frozen camera must not hand out seconds.
    const step = Math.min(dt, 250);
    this.holdMs += step;
    this.streakMs += step;
    this.bestStreakMs = Math.max(this.bestStreakMs, this.streakMs);
  }

  private endHold(events: TrackEvent[], hint?: HintKey) {
    this.holding = false;
    this.lastActivity = this.lastUpdate;
    events.push({ type: 'holdOff', hint });
  }

  /* ---------- form ---------- */

  private judge(body: Body, dt: number, position: number): Verdict {
    const p = this.profile;
    const alpha = 1 - Math.exp(-dt / 140);
    let warn: Verdict | undefined;
    for (let i = 0; i < p.rules.length; i++) {
      const rule = p.rules[i]!;
      if (p.kind === 'reps' && ((rule.when === 'peak' && position < p.depth) || (rule.when === 'rest' && position > p.back))) {
        this.ruleValues[i] = undefined;
        continue;
      }
      const raw = readMetric(body, rule, this.near);
      if (raw === undefined) continue;
      const previous = this.ruleValues[i];
      const v = previous === undefined ? raw : previous + alpha * (raw - previous);
      this.ruleValues[i] = v;
      if (v < rule.min) return { level: 'bad', hint: rule.below ?? 'straight' };
      if (v > rule.max) return { level: 'bad', hint: rule.above ?? 'straight' };
      if (!warn && rule.soft > 0) {
        if (v < rule.min + rule.soft) warn = { level: 'warn', hint: rule.below ?? 'straight' };
        else if (v > rule.max - rule.soft) warn = { level: 'warn', hint: rule.above ?? 'straight' };
      }
    }
    return warn ?? { level: 'good' };
  }

  private note(hint: HintKey) {
    this.hintCounts.set(hint, (this.hintCounts.get(hint) ?? 0) + 1);
  }

  /** Says a mistake once it has lasted a moment, and not again right away. */
  private mention(t: number, verdict: Verdict, events: TrackEvent[]) {
    if (verdict.level === 'good' || !verdict.hint) {
      this.violatedSince = undefined;
      this.violatedHint = undefined;
      return;
    }
    if (this.violatedHint !== verdict.hint) {
      this.violatedHint = verdict.hint;
      this.violatedSince = t;
    }
    if (t - this.violatedSince! < this.config.ruleHoldMs) return;
    const wait = verdict.hint === this.lastHint ? this.config.hintEveryMs * 1.6 : this.config.hintEveryMs;
    if (t - this.lastHintAt < wait) return;
    this.lastHintAt = t;
    this.lastHint = verdict.hint;
    this.note(verdict.hint);
    events.push({ type: 'hint', hint: verdict.hint, level: verdict.level });
  }

  private checkEnd(t: number, events: TrackEvent[]) {
    const idle = this.config.idleEndMs;
    if (!idle || this.phase !== 'active') return;
    const worked = this.profile.kind === 'hold' ? this.holdMs >= 3000 && !this.holding : this.count > 0 && !this.attempt && this.swingSign === 0;
    if (worked && t - this.lastActivity >= idle) {
      this.phase = 'done';
      events.push({ type: 'setEnd' });
    }
  }

  summary(): TrackSummary {
    const seen = this.reps.filter((r) => !r.manual);
    return {
      kind: this.profile.kind,
      reps: this.count,
      manual: this.count - seen.length,
      shallow: this.shallow,
      quality: seen.length ? Math.round(mean(seen.map((r) => r.quality))) : 0,
      repTimes: this.reps.map((r) => r.atMs),
      holdMs: Math.round(this.holdMs),
      bestStreakMs: Math.round(this.bestStreakMs),
      formScore: this.framesInPosture ? Math.round(100 * (1 - this.framesBad / this.framesInPosture)) : 0,
      hints: [...this.hintCounts.entries()].map(([hint, count]) => ({ hint, count })).sort((a, b) => b.count - a.count),
    };
  }
}
