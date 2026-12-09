/**
 * Follows the person over time and hands one Measurement per frame to the rep counter.
 *
 * Two signals feed the counter:
 *  - 'arm': the real elbow angle, used when the camera sees the person from the side and the arm is seen.
 *  - 'height': how far the shoulders (or, when they are hidden, the head) have dropped from their highest
 *    point, converted into an equivalent elbow angle. This works from the front and back, and when the arm
 *    disappears at the bottom of a push-up because the head or the body hides it.
 * The drop is measured in metres, estimated from the size of the shoulders, upper arm or torso in the picture.
 * See docs/pose.md.
 */
import { HEAD, SEEN, SideSelector, classifyView, measure, type Landmark, type Measurement, type Side, type Source, type View } from './pose-geometry';
import { OneEuro } from './rep-counter';
import { mean, median } from './util';

/** A drop of the shoulders by this many metres counts like an elbow bent to 90 degrees. */
export const FULL_DROP_M = 0.15;
/** Equivalent elbow angle at the top and at the full drop. */
export const PSEUDO_TOP = 160;
export const PSEUDO_FULL = 90;

const WINDOW_MS = 8000;
const MIN_TOP_MS = 600;
const SHOULDER_WIDTH_M = 0.4;
const UPPER_ARM_M = 0.3;
const TORSO_M = 0.5;
const HEAD_WIDTH_M = 0.155;

type Kind = 'shoulders' | 'shoulder' | 'head';

/** Equivalent elbow angle for a drop in metres. */
export const angleFromDrop = (dropM: number) => Math.max(40, PSEUDO_TOP - (dropM / FULL_DROP_M) * (PSEUDO_TOP - PSEUDO_FULL));

/** Drop in metres for an equivalent elbow angle. */
export const dropFromAngle = (angle: number) => ((PSEUDO_TOP - angle) / (PSEUDO_TOP - PSEUDO_FULL)) * FULL_DROP_M;

/** Smoothed vertical position of one body part and its highest point in the last few seconds. */
class HeightSeries {
  private readonly filter = new OneEuro(1.5, 0.02);
  private samples: { t: number; y: number }[] = [];

  push(y: number, t: number): number {
    const smooth = this.filter.next(y, t);
    this.samples.push({ t, y: smooth });
    return smooth;
  }

  /** Highest position (smallest y) in the window, once there is enough history. */
  top(t: number): number | undefined {
    while (this.samples.length && t - this.samples[0]!.t > WINDOW_MS) this.samples.shift();
    const first = this.samples[0];
    if (!first || t - first.t < MIN_TOP_MS) return undefined;
    let top = Infinity;
    for (const s of this.samples) top = Math.min(top, s.y);
    return top;
  }

  reset() {
    this.filter.reset();
    this.samples = [];
  }
}

interface Height {
  kind: Kind;
  dropM: number;
  visibility: number;
  inside: boolean;
}

export class PoseTracker {
  private readonly sides = new SideSelector();
  private readonly series: Record<Kind, HeightSeries> = { shoulders: new HeightSeries(), shoulder: new HeightSeries(), head: new HeightSeries() };
  private votes: View[] = [];
  private shown: View = 'unknown';
  private pxPerM?: number;
  private lastEffective?: number;
  private lastEffectiveAt = 0;
  private lastSource?: Source;
  private offset = 0;
  private lastTime = 0;
  private armBadSince?: number;

  /** The current view, steady over about half a second. */
  get view(): View {
    return this.shown;
  }

  reset() {
    this.sides.reset();
    for (const s of Object.values(this.series)) s.reset();
    this.votes = [];
    this.shown = 'unknown';
    this.pxPerM = undefined;
    this.lastEffective = undefined;
    this.lastSource = undefined;
    this.offset = 0;
    this.armBadSince = undefined;
  }

  /** A view that is not clear (head only, hidden shoulders) never overrides the last clear one. */
  private vote(view: View) {
    if (view === 'unknown') return;
    this.votes.push(view);
    if (this.votes.length > 30) this.votes.shift();
    const counts = new Map<View, number>();
    for (const v of this.votes) counts.set(v, (counts.get(v) ?? 0) + 1);
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= Math.min(8, this.votes.length * 0.6) && best[1] / this.votes.length >= 0.6) this.shown = best[0];
  }

  private updateScale(lm: Landmark[], width: number, height: number, faced: boolean, side: Side) {
    const at = (i: number) => {
      const p = lm[i];
      return p && (p.visibility ?? 0) >= 0.5 ? { x: p.x * width, y: p.y * height } : undefined;
    };
    const dist = (a?: { x: number; y: number }, b?: { x: number; y: number }) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0);
    const estimates: number[] = [];
    if (faced) {
      const shoulders = dist(at(11), at(12));
      if (shoulders > 0) estimates.push(shoulders / SHOULDER_WIDTH_M);
      else {
        const ears = dist(at(7), at(8));
        if (ears > 0) estimates.push(ears / HEAD_WIDTH_M);
      }
    } else {
      const s = side === 'left' ? 11 : 12;
      const upperArm = dist(at(s), at(s + 2));
      const torso = dist(at(s), at(s + 12));
      if (upperArm > 0) estimates.push(upperArm / UPPER_ARM_M);
      if (torso > 0) estimates.push(torso / TORSO_M);
    }
    if (!estimates.length) return;
    const estimate = median(estimates);
    if (!this.pxPerM) this.pxPerM = estimate;
    else if (Math.abs(estimate / this.pxPerM - 1) < 0.35) this.pxPerM += 0.06 * (estimate - this.pxPerM);
  }

  private heights(lm: Landmark[], width: number, height: number, faced: boolean, side: Side, t: number): Height | undefined {
    const px = (i: number) => {
      const p = lm[i];
      return p ? { x: p.x * width, y: p.y * height, v: p.visibility ?? 0 } : undefined;
    };
    const l = px(11);
    const r = px(12);
    const near = side === 'left' ? l : r;
    const anchors: Partial<Record<Kind, { x: number; y: number; v: number }>> = {};
    if (l && r && l.v >= SEEN && r.v >= SEEN) anchors.shoulders = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2, v: Math.min(l.v, r.v) };
    if (near && near.v >= SEEN) anchors.shoulder = near;
    const nose = px(0);
    if (nose && nose.v >= 0.4) anchors.head = nose;
    else {
      const points = HEAD.map(px).filter((p): p is NonNullable<typeof p> => !!p && p.v >= SEEN);
      if (points.length >= 2) anchors.head = { x: mean(points.map((p) => p.x)), y: mean(points.map((p) => p.y)), v: mean(points.map((p) => p.v)) };
    }
    const inside = (p: { x: number; y: number }) => p.x >= -0.02 * width && p.x <= 1.02 * width && p.y >= -0.02 * height && p.y <= 1.02 * height;

    const found: Partial<Record<Kind, { dropPx: number; v: number; inside: boolean }>> = {};
    for (const kind of Object.keys(anchors) as Kind[]) {
      const a = anchors[kind]!;
      const y = this.series[kind].push(a.y, t);
      const top = this.series[kind].top(t);
      if (top !== undefined) found[kind] = { dropPx: Math.max(0, y - top), v: a.v, inside: inside(a) };
    }
    if (!this.pxPerM) return undefined;
    const order: Kind[] = faced ? ['shoulders', 'head', 'shoulder'] : ['shoulder', 'shoulders', 'head'];
    for (const kind of order) {
      const f = found[kind];
      if (f) return { kind, dropM: f.dropPx / this.pxPerM, visibility: f.v, inside: f.inside };
    }
    return undefined;
  }

  /** One frame in, one measurement out. Undefined when nobody is detected. */
  process(lm: Landmark[] | undefined, width: number, height: number, t: number): Measurement | undefined {
    if (!lm) return undefined;
    this.vote(classifyView(lm, width, height));
    const side = this.sides.pick(lm, t);
    const arm = measure(lm, width, height, side);
    if (!arm) return undefined;
    const faced = this.shown === 'front' || this.shown === 'back';
    this.updateScale(lm, width, height, faced, side);
    const h = this.heights(lm, width, height, faced, side, t);

    const shoulders = (() => {
      const l = lm[11];
      const r = lm[12];
      return l && r && (l.visibility ?? 0) >= SEEN && (r.visibility ?? 0) >= SEEN ? Math.hypot((l.x - r.x) * width, (l.y - r.y) * height) / width : 0;
    })();

    const armOk = arm.visibility >= SEEN && !faced;
    if (armOk) this.armBadSince = undefined;
    else this.armBadSince ??= t;
    // A single frame without the hand must not switch the source back and forth.
    const hold = !armOk && !faced && this.lastSource === 'arm' && this.lastEffective !== undefined && t - this.armBadSince! < 120 && t - this.lastEffectiveAt < 200;
    let source: Source = 'arm';
    let raw = hold ? this.lastEffective! - this.offset : arm.elbow;
    let visibility = hold ? SEEN + 0.01 : arm.visibility;
    let inFrame = arm.inFrame;
    if (!armOk && !hold && h && h.visibility >= SEEN) {
      source = 'height';
      raw = angleFromDrop(h.dropM);
      visibility = h.visibility;
      inFrame = h.inside;
    }

    // Switching the source must not look like a jump of the arm: carry the difference over and fade it out.
    const dt = this.lastTime ? Math.min(0.5, (t - this.lastTime) / 1000) : 0.033;
    this.lastTime = t;
    if (this.lastSource && this.lastSource !== source && this.lastEffective !== undefined && t - this.lastEffectiveAt < 1000) {
      this.offset = this.lastEffective - raw;
    }
    this.offset *= Math.exp(-dt / 0.5);
    const effective = raw + this.offset;
    this.lastEffective = effective;
    this.lastEffectiveAt = t;
    this.lastSource = source;

    return {
      ...arm,
      elbow: effective,
      visibility,
      view: this.shown,
      source,
      dropCm: h ? Math.round(h.dropM * 100) : 0,
      shoulderShare: shoulders,
      inFrame,
      trunk: faced ? 0 : arm.trunk,
      body: faced ? 180 : arm.body,
      hipOffset: faced ? 0 : arm.hipOffset,
      headDrop: faced ? 0 : arm.headDrop,
      bodyKnown: faced ? false : arm.bodyKnown,
    };
  }
}
