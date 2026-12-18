/**
 * The handful of joints the generic exercise tracker works with, and the measures taken from them.
 * Everything is 2D in picture coordinates (pixels, y pointing down), so the same code reads a camera
 * frame and a projected pose of the exercise figure.
 */
import { SEEN, angleAt, type Landmark } from '../pose-geometry';

export interface Pt {
  x: number;
  y: number;
  /** Visibility 0..1. */
  v: number;
}

export type Half = 'L' | 'R';
type Limb = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle';
export type JointName = 'nose' | `${Limb}${Half}`;
export type Body = Record<JointName, Pt>;

/** BlazePose numbering of the joints used here. */
export const JOINT_INDEX: Record<JointName, number> = {
  nose: 0,
  shoulderL: 11,
  shoulderR: 12,
  elbowL: 13,
  elbowR: 14,
  wristL: 15,
  wristR: 16,
  hipL: 23,
  hipR: 24,
  kneeL: 25,
  kneeR: 26,
  ankleL: 27,
  ankleR: 28,
};

export const JOINT_NAMES = Object.keys(JOINT_INDEX) as JointName[];

/** Normalized landmarks (0..1) to pixel joints. Undefined when the model delivered nothing usable. */
export function bodyFromLandmarks(lm: Landmark[] | undefined, width: number, height: number): Body | undefined {
  if (!lm) return undefined;
  const body = {} as Body;
  for (const name of JOINT_NAMES) {
    const p = lm[JOINT_INDEX[name]];
    if (!p) return undefined;
    body[name] = { x: p.x * width, y: p.y * height, v: p.visibility ?? 0 };
  }
  return body;
}

/**
 * knee: hip, knee, ankle. hip: shoulder, hip, knee. body: shoulder, hip, ankle. elbow: shoulder, elbow, wrist.
 * arm: hip, shoulder, wrist (0 = arm hangs, 180 = straight overhead). All in degrees.
 * trunk and thigh: steepness against the floor, 0 = lying, 90 = upright.
 * line and lineKnee: how far the hip is off the line from the shoulder to the ankle (or knee), in torso
 * lengths; positive means the hip hangs lower in the picture.
 * stack: sideways distance between elbow and shoulder, prop: how far the shoulder is above the elbow,
 * rise: how far the hip is above the shoulder (all in torso lengths).
 * span: distance between the two wrists in shoulder widths (front view; hands together is small, arms spread wide is large).
 */
export type MetricId = 'knee' | 'hip' | 'body' | 'elbow' | 'arm' | 'trunk' | 'thigh' | 'line' | 'lineKnee' | 'stack' | 'prop' | 'rise' | 'span';

/** near: the side facing the camera. diff: right minus left, so alternating legs swing between plus and minus. */
export type Combine = 'near' | 'min' | 'max' | 'mean' | 'diff';

export interface MetricRef {
  metric: MetricId;
  combine?: Combine;
}

const steepness = (a: Pt, b: Pt) => (Math.atan2(Math.abs(a.y - b.y), Math.abs(a.x - b.x)) * 180) / Math.PI;
const seen = (...points: Pt[]) => points.every((p) => p.v >= SEEN);

function offLine(from: Pt, to: Pt, hip: Pt, torso: number): number {
  const dx = to.x - from.x;
  const onLine = Math.abs(dx) < 1e-3 ? from.y : from.y + ((to.y - from.y) * (hip.x - from.x)) / dx;
  return (hip.y - onLine) / torso;
}

/** One measure on one side of the body. Undefined when one of its joints is not seen. */
export function sideMetric(b: Body, metric: MetricId, half: Half): number | undefined {
  const s = b[`shoulder${half}`];
  const e = b[`elbow${half}`];
  const w = b[`wrist${half}`];
  const h = b[`hip${half}`];
  const k = b[`knee${half}`];
  const a = b[`ankle${half}`];
  const torso = Math.hypot(s.x - h.x, s.y - h.y) || 1;
  switch (metric) {
    case 'knee':
      return seen(h, k, a) ? angleAt(h, k, a) : undefined;
    case 'hip':
      return seen(s, h, k) ? angleAt(s, h, k) : undefined;
    case 'body':
      return seen(s, h, a) ? angleAt(s, h, a) : undefined;
    case 'elbow':
      return seen(s, e, w) ? angleAt(s, e, w) : undefined;
    case 'arm':
      return seen(h, s, w) ? angleAt(h, s, w) : undefined;
    case 'trunk':
      return seen(s, h) ? steepness(s, h) : undefined;
    case 'thigh':
      return seen(h, k) ? steepness(h, k) : undefined;
    case 'line':
      return seen(s, h, a) ? offLine(s, a, h, torso) : undefined;
    case 'lineKnee':
      return seen(s, h, k) ? offLine(s, k, h, torso) : undefined;
    case 'stack':
      return seen(s, e) ? Math.abs(e.x - s.x) / torso : undefined;
    case 'prop':
      return seen(s, e, h) ? (e.y - s.y) / torso : undefined;
    case 'rise':
      return seen(s, h) ? (s.y - h.y) / torso : undefined;
    case 'span': {
      // Both sides give the same value: it needs both shoulders and both wrists.
      const sl = b.shoulderL;
      const sr = b.shoulderR;
      const wl = b.wristL;
      const wr = b.wristR;
      return seen(sl, sr, wl, wr) ? Math.hypot(wl.x - wr.x, wl.y - wr.y) / (Math.hypot(sl.x - sr.x, sl.y - sr.y) || 1) : undefined;
    }
  }
}

/**
 * A measure over both sides. `near` is the side facing the camera. With `strict` a hidden side gives
 * no value at all; otherwise the seen side stands in for the hidden one.
 */
export function readMetric(b: Body, ref: MetricRef, near: Half, strict = false): number | undefined {
  const combine = ref.combine ?? 'near';
  const far: Half = near === 'L' ? 'R' : 'L';
  const n = sideMetric(b, ref.metric, near);
  if (combine === 'near') return n ?? (strict ? undefined : sideMetric(b, ref.metric, far));
  const f = sideMetric(b, ref.metric, far);
  if (combine === 'diff') {
    const right = near === 'R' ? n : f;
    const left = near === 'R' ? f : n;
    return right === undefined || left === undefined ? undefined : right - left;
  }
  if (n === undefined || f === undefined) return strict ? undefined : (n ?? f);
  return combine === 'min' ? Math.min(n, f) : combine === 'max' ? Math.max(n, f) : (n + f) / 2;
}
