/**
 * Pure body model of the 3D exercise figure: bone frames derived from the solved skeleton, joint
 * angles, view presets and the camera fit. The body mesh itself comes from body.ts. No DOM and no
 * three.js in here, so a plain node script can check all of it (scripts/simulate-figure.ts).
 *
 * Conventions: poses are in metres, x along the exercise direction, y up with the floor at y = 0,
 * z sideways (the figure's right side). Every bone frame is right handed: y runs along the bone,
 * z points to the front of the limb (biceps side of an arm, knee cap side of a leg, chest side of
 * the torso) and x = y × z. With the torso upright this makes x the figure's LEFT side.
 */
import type { Muscle } from '../../domain/exercises';
import { BONES, poseAt, skeleton, type Skeleton, type Vec } from './engine';
import type { Motion, Pose, V } from './poses';

/* ---------- vector helpers (write into the first argument, no allocation) ---------- */

const set = (o: Vec, x: number, y: number, z: number): Vec => {
  o[0] = x;
  o[1] = y;
  o[2] = z;
  return o;
};
const copy = (o: Vec, a: V): Vec => set(o, a[0], a[1], a[2]);
const sub = (o: Vec, a: V, b: V): Vec => set(o, a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const cross = (o: Vec, a: V, b: V): Vec => {
  const x = a[1] * b[2] - a[2] * b[1];
  const y = a[2] * b[0] - a[0] * b[2];
  const z = a[0] * b[1] - a[1] * b[0];
  return set(o, x, y, z);
};
const normalize = (o: Vec, fallback: V = [0, 1, 0]): Vec => {
  const l = len(o);
  return l > 1e-9 ? set(o, o[0] / l, o[1] / l, o[2] / l) : copy(o, fallback);
};
/** o = v without its component along the unit vector `onto`. */
const perp = (o: Vec, v: V, onto: V): Vec => {
  const k = dot(v, onto);
  return set(o, v[0] - onto[0] * k, v[1] - onto[1] * k, v[2] - onto[2] * k);
};
const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const X_AXIS: V = [1, 0, 0];
const Y_AXIS: V = [0, 1, 0];
const Z_AXIS: V = [0, 0, 1];
const E_DEFAULT: V = [-1, 0, 0.3];
const K_DEFAULT: V = [1, 0, 0];

/* ---------- bone frames ---------- */

export type BoneId =
  | 'lower'
  | 'upper'
  | 'neck'
  | 'head'
  | 'upperArmR'
  | 'upperArmL'
  | 'foreArmR'
  | 'foreArmL'
  | 'handR'
  | 'handL'
  | 'thighR'
  | 'thighL'
  | 'shinR'
  | 'shinL'
  | 'footR'
  | 'footL';

export const BONE_IDS: readonly BoneId[] = [
  'lower',
  'upper',
  'neck',
  'head',
  'upperArmR',
  'upperArmL',
  'foreArmR',
  'foreArmL',
  'handR',
  'handL',
  'thighR',
  'thighL',
  'shinR',
  'shinL',
  'footR',
  'footL',
];

export interface Frame {
  /** Start joint. */
  o: Vec;
  x: Vec;
  /** Along the bone, away from the start joint. */
  y: Vec;
  /** Front of the limb. */
  z: Vec;
  /** Distance between the two joints of this bone. */
  len: number;
}

const makeFrame = (): Frame => ({ o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], len: 0 });

export interface Rig {
  bones: Record<BoneId, Frame>;
  /** Unit vector pelvis to chest. */
  up: Vec;
  /** Front of the chest (unit, perpendicular to the upper spine). */
  front: Vec;
  /** Shoulder line towards the figure's right. */
  right: Vec;
  /** Horizontal unit vector the figure faces (or its head points to when lying down). */
  heading: Vec;
}

export function makeRig(): Rig {
  const bones = {} as Record<BoneId, Frame>;
  for (const id of BONE_IDS) bones[id] = makeFrame();
  return { bones, up: [0, 1, 0], front: [1, 0, 0], right: [0, 0, 1], heading: [1, 0, 0] };
}

/** Right handed frame: y along `dir`, z as close to `hint` as possible, x = y × z. Sets len. */
function orient(f: Frame, dir: V, hint: V, fallback: V): void {
  const l = len(dir);
  if (l > 1e-9) set(f.y, dir[0] / l, dir[1] / l, dir[2] / l);
  f.len = l;
  const z = f.z;
  perp(z, hint, f.y);
  if (len(z) < 1e-4) perp(z, fallback, f.y);
  if (len(z) < 1e-4) perp(z, Math.abs(f.y[1]) < 0.9 ? Y_AXIS : X_AXIS, f.y);
  normalize(z, Z_AXIS);
  cross(f.x, f.y, z);
}


/** Column major 4x4 matrix of a frame (x, y scaled by sy, z, origin). */
export function boneMatrix(f: Frame, sy: number, out: number[]): void {
  out[0] = f.x[0];
  out[1] = f.x[1];
  out[2] = f.x[2];
  out[3] = 0;
  out[4] = f.y[0] * sy;
  out[5] = f.y[1] * sy;
  out[6] = f.y[2] * sy;
  out[7] = 0;
  out[8] = f.z[0];
  out[9] = f.z[1];
  out[10] = f.z[2];
  out[11] = 0;
  out[12] = f.o[0];
  out[13] = f.o[1];
  out[14] = f.o[2];
  out[15] = 1;
}

const LT: Frame = makeFrame();
/**
 * Matrix that maps a unit cylinder (y from 0 to 1, radius 1) onto the segment a to b with the given
 * radius: position, orientation and length from two points.
 */
export function limbTransform(a: V, b: V, radius: number, out: number[]): void {
  copy(LT.o, a);
  const d = sub(T_A, b, a);
  orient(LT, d, Z_AXIS, X_AXIS);
  out[0] = LT.x[0] * radius;
  out[1] = LT.x[1] * radius;
  out[2] = LT.x[2] * radius;
  out[3] = 0;
  out[4] = LT.y[0] * LT.len;
  out[5] = LT.y[1] * LT.len;
  out[6] = LT.y[2] * LT.len;
  out[7] = 0;
  out[8] = LT.z[0] * radius;
  out[9] = LT.z[1] * radius;
  out[10] = LT.z[2] * radius;
  out[11] = 0;
  out[12] = a[0];
  out[13] = a[1];
  out[14] = a[2];
  out[15] = 1;
}

/* ---------- supports: floor, box tops and walls that hands and feet rest on ---------- */

export interface Plane {
  /** Unit normal pointing to the side the figure is on. */
  n: V;
  /** n · p = d on the plane. */
  d: number;
  /** Preferred direction of the fingers when a hand lies flat on the plane. */
  tangent: V | null;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

const INF = 1e9;

export function supportPlanes(motion: Motion): Plane[] {
  const planes: Plane[] = [{ n: Y_AXIS, d: 0, tangent: null, x0: -INF, x1: INF, y0: -INF, y1: INF, z0: -INF, z1: INF }];
  const firstX = motion.frames[0]?.p[0] ?? 0;
  for (const prop of motion.props ?? []) {
    if (prop.type === 'box') {
      const m = 0.05;
      const d = (prop.d ?? 0.5) / 2;
      planes.push({ n: Y_AXIS, d: prop.h, tangent: null, x0: prop.x - prop.w / 2 - m, x1: prop.x + prop.w / 2 + m, y0: -INF, y1: INF, z0: -d - m, z1: d + m });
    } else if (prop.type === 'wall') {
      const n: V = firstX >= prop.x ? [1, 0, 0] : [-1, 0, 0];
      planes.push({ n, d: n[0] * prop.x, tangent: Y_AXIS, x0: -INF, x1: INF, y0: 0, y1: 2.1, z0: -0.8, z1: 0.8 });
    }
  }
  return planes;
}

const inside = (pl: Plane, p: V) => p[0] >= pl.x0 && p[0] <= pl.x1 && p[1] >= pl.y0 && p[1] <= pl.y1 && p[2] >= pl.z0 && p[2] <= pl.z1;

/* ---------- solving the rig ---------- */

const T_A: Vec = [0, 0, 0];
const T_B: Vec = [0, 0, 0];
const T_C: Vec = [0, 0, 0];
const T_D: Vec = [0, 0, 0];
const SIDE: Vec = [0, 0, 1];
const HIP_SIDE: Vec = [0, 0, 1];
const POLE: Vec = [0, 0, 1];
const BEND_R: Vec = [0, 0, 1];
const BEND_L: Vec = [0, 0, 1];
const INWARD: Vec = [0, 0, 1];
const FREE_FINGERS: Vec = [0, 1, 0];
const FREE_PALM: Vec = [0, 0, 1];
const WANTED_PALM: Vec = [0, 0, 1];
const CONTACT_FINGERS: Vec = [0, 1, 0];
const CONTACT_PALM: Vec = [0, 0, 1];
const MIX_A: Vec = [0, 0, 0];
const MIX_B: Vec = [0, 0, 0];
const TOE: Vec = [0, 0, 1];
const DORSAL: Vec = [0, 1, 0];
const TOE_H: Vec = [1, 0, 0];

const mirrorInto = (o: Vec, a: V): Vec => set(o, a[0], a[1], -a[2]);

/** Direction in which the middle joint of a two bone limb sticks out (elbow tip, knee cap). */
function bendDirection(root: V, joint: V, end: V, pole: V, out: Vec): Vec {
  const n = normalize(sub(T_A, end, root), Y_AXIS);
  const rj = sub(T_B, joint, root);
  const along = dot(rj, n);
  set(out, rj[0] - n[0] * along, rj[1] - n[1] * along, rj[2] - n[2] * along);
  if (len(out) < 1e-6) {
    perp(out, pole, n);
    if (len(out) < 1e-4) perp(out, Z_AXIS, n);
  }
  return normalize(out, Z_AXIS);
}

/** Frames of the two bones of an arm or a leg. sign = -1: front is opposite to the bend (arms). */
function limbFrames(root: V, joint: V, end: V, bend: V, sign: 1 | -1, upper: Frame, lower: Frame): void {
  const hint = set(T_C, bend[0] * sign, bend[1] * sign, bend[2] * sign);
  copy(upper.o, root);
  orient(upper, sub(T_D, joint, root), hint, Z_AXIS);
  copy(lower.o, joint);
  orient(lower, sub(T_D, end, joint), hint, Z_AXIS);
}

/** Height of the finger tips over a plane when the fingers swing by t towards the direction lying on it. */
function fingerTipHeight(origin: V, plane: Plane, t: number): number {
  set(T_A, MIX_A[0] * (1 - t) + CONTACT_FINGERS[0] * t, MIX_A[1] * (1 - t) + CONTACT_FINGERS[1] * t, MIX_A[2] * (1 - t) + CONTACT_FINGERS[2] * t);
  normalize(T_A, MIX_A);
  return dot(plane.n, origin) - plane.d + dot(plane.n, T_A) * HAND_LEN - 0.012;
}

/** Height of the wrist joint over a surface the palm rests on (the real wrist is about 5 cm thick). */
const WRIST_LIFT = 0.03;

function placeHand(h: Frame, wrist: V, fore: Frame, isRight: boolean, rig: Rig, planes: readonly Plane[], palm?: V): void {
  // Free hand: fingers continue the forearm; palm towards the body, or forwards when reaching up, unless the pose says.
  copy(FREE_FINGERS, fore.y);
  const k = isRight ? -1 : 1;
  set(INWARD, rig.right[0] * k, rig.right[1] * k, rig.right[2] * k);
  const wanted = palm ? set(WANTED_PALM, palm[0], palm[1], isRight ? palm[2] : -palm[2]) : fore.y[1] > 0.7 ? rig.heading : INWARD;
  perp(FREE_PALM, wanted, FREE_FINGERS);
  if (len(FREE_PALM) < 1e-3) perp(FREE_PALM, INWARD, FREE_FINGERS);
  if (len(FREE_PALM) < 1e-3) perp(FREE_PALM, Z_AXIS, FREE_FINGERS);
  normalize(FREE_PALM, Z_AXIS);

  // The nearest surface below or in front of the wrist.
  let plane: Plane | null = null;
  let nearest = 0.3;
  for (const pl of planes) {
    if (!inside(pl, wrist)) continue;
    const dist = dot(pl.n, wrist) - pl.d;
    if (dist >= -0.04 && dist < nearest) {
      nearest = dist;
      plane = pl;
    }
  }
  copy(h.o, wrist);
  copy(MIX_A, FREE_FINGERS);
  copy(MIX_B, FREE_PALM);
  if (plane) {
    // Resting on it: flat, fingers along the surface, palm pressed into it. Blended in over the last centimetres.
    perp(CONTACT_FINGERS, plane.tangent ?? rig.heading, plane.n);
    if (len(CONTACT_FINGERS) < 1e-3) perp(CONTACT_FINGERS, fore.y, plane.n);
    normalize(CONTACT_FINGERS, rig.heading);
    set(CONTACT_PALM, -plane.n[0], -plane.n[1], -plane.n[2]);
    const weight = 1 - smoothstep(0.045, 0.11, nearest);
    if (weight > 0) {
      const shift = clamp(plane.d + WRIST_LIFT - dot(plane.n, wrist), -0.05, 0.05) * weight;
      h.o[0] += plane.n[0] * shift;
      h.o[1] += plane.n[1] * shift;
      h.o[2] += plane.n[2] * shift;
      for (let i = 0; i < 3; i++) {
        MIX_A[i] = FREE_FINGERS[i]! * (1 - weight) + CONTACT_FINGERS[i]! * weight;
        MIX_B[i] = FREE_PALM[i]! * (1 - weight) + CONTACT_PALM[i]! * weight;
      }
    }
    normalize(MIX_A, fore.y);
    // Fingers must not dig into the surface: swing them towards it until the tips clear it.
    if (fingerTipHeight(h.o, plane, 0) < 0) {
      let lo = 0;
      let hi = 1;
      if (fingerTipHeight(h.o, plane, 1) >= 0) {
        for (let i = 0; i < 14; i++) {
          const mid = (lo + hi) / 2;
          if (fingerTipHeight(h.o, plane, mid) < 0) lo = mid;
          else hi = mid;
        }
      } else {
        hi = 1;
      }
      fingerTipHeight(h.o, plane, hi);
      copy(MIX_A, T_A);
    }
  }
  normalize(MIX_A, fore.y);
  perp(MIX_B, MIX_B, MIX_A);
  if (len(MIX_B) < 1e-3) perp(MIX_B, FREE_PALM, MIX_A);
  normalize(MIX_B, Z_AXIS);
  // Local z is the back of the hand, so the palm faces -z.
  set(MIX_B, -MIX_B[0], -MIX_B[1], -MIX_B[2]);
  copy(h.y, MIX_A);
  copy(h.z, MIX_B);
  cross(h.x, h.y, h.z);
  h.len = HAND_LEN;
}

/** Toe tip and sole level of the foot model, used to keep it above the ground. */
const TOE_REACH = 0.19;
const SOLE_DROP = 0.058;
export const HAND_LEN = 0.18;

/** Height of the toe tip over the surface when the toes are swung by t towards the horizontal. Leaves the foot axes in MIX_A / MIX_B. */
function toeTipHeight(ankle: V, level: number, t: number): number {
  set(MIX_A, TOE[0] * (1 - t) + TOE_H[0] * t, TOE[1] * (1 - t) + TOE_H[1] * t, TOE[2] * (1 - t) + TOE_H[2] * t);
  normalize(MIX_A, TOE);
  perp(MIX_B, DORSAL, MIX_A);
  normalize(MIX_B, DORSAL);
  return ankle[1] + MIX_A[1] * TOE_REACH - MIX_B[1] * SOLE_DROP - level;
}

function placeFoot(f: Frame, ankle: V, shin: Frame, bend: V, rig: Rig, planes: readonly Plane[], toe?: V): void {
  // Neutral ankle: toes point along the knee cap direction, square to the shin.
  if (toe) copy(TOE, toe);
  else perp(TOE, bend, shin.y);
  normalize(TOE, rig.heading);
  set(DORSAL, -shin.y[0], -shin.y[1], -shin.y[2]);
  // Highest surface below the ankle.
  let level = 0;
  for (const pl of planes) {
    if (pl.n[1] < 0.99 || !inside(pl, ankle) || pl.d > ankle[1] + 0.02) continue;
    if (pl.d > level) level = pl.d;
  }
  // Horizontal direction the toes can swing towards when the foot would sink into the surface (on the ball of the foot).
  set(TOE_H, TOE[0], 0, TOE[2]);
  if (len(TOE_H) < 0.25) copy(TOE_H, rig.heading);
  normalize(TOE_H, rig.heading);
  let t = 0;
  if (toeTipHeight(ankle, level, 0) < -0.004) {
    if (toeTipHeight(ankle, level, 1) < -0.004) {
      t = 1;
    } else {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (toeTipHeight(ankle, level, mid) < -0.004) lo = mid;
        else hi = mid;
      }
      t = hi;
    }
  }
  toeTipHeight(ankle, level, t);
  copy(f.o, ankle);
  copy(f.y, MIX_A);
  copy(f.z, MIX_B);
  cross(f.x, f.y, f.z);
  f.len = TOE_REACH;
}

/** Solve all bone frames for a pose and its skeleton. Writes into `rig`, allocates nothing. */
export function solveRig(pose: Pose, s: Skeleton, planes: readonly Plane[], rig: Rig): void {
  const b = rig.bones;
  copy(SIDE, pose.side ?? Z_AXIS);
  normalize(SIDE, Z_AXIS);
  copy(HIP_SIDE, pose.hipSide ?? Z_AXIS);
  normalize(HIP_SIDE, Z_AXIS);
  copy(rig.right, SIDE);

  // Torso: lower part (pelvis to the middle of the spine) follows the hips, the upper part the shoulders.
  const lowDir = sub(T_A, s.mid, s.pelvis);
  const lowUp = normalize(copy(T_B, lowDir), Y_AXIS);
  copy(b.lower.o, s.pelvis);
  orient(b.lower, lowDir, cross(T_C, lowUp, HIP_SIDE), X_AXIS);
  const upDir = sub(T_A, s.chest, s.mid);
  const upUp = normalize(copy(T_B, upDir), Y_AXIS);
  copy(b.upper.o, s.mid);
  orient(b.upper, upDir, cross(T_C, upUp, SIDE), X_AXIS);
  sub(rig.up, s.chest, s.pelvis);
  normalize(rig.up, Y_AXIS);
  copy(rig.front, b.upper.z);

  // Heading: where the figure looks, or where its head points when it lies down.
  if (Math.hypot(rig.up[0], rig.up[2]) > 0.55) set(rig.heading, rig.up[0], 0, rig.up[2]);
  else set(rig.heading, rig.front[0], 0, rig.front[2]);
  if (len(rig.heading) < 0.3) set(rig.heading, rig.up[0], 0, rig.up[2]);
  normalize(rig.heading, X_AXIS);

  // Neck and head share one orientation: facing along the chest front, square to the neck.
  copy(b.neck.o, s.chest);
  orient(b.neck, sub(T_A, s.head, s.chest), b.upper.z, X_AXIS);
  copy(b.head.o, s.head);
  copy(b.head.x, b.neck.x);
  copy(b.head.y, b.neck.y);
  copy(b.head.z, b.neck.z);
  b.head.len = b.neck.len;

  // Arms.
  const poleR = pose.e ?? E_DEFAULT;
  bendDirection(s.shoulderR, s.elbowR, s.handR, poleR, BEND_R);
  limbFrames(s.shoulderR, s.elbowR, s.handR, BEND_R, -1, b.upperArmR, b.foreArmR);
  mirrorInto(POLE, poleR);
  bendDirection(s.shoulderL, s.elbowL, s.handL, pose.el ?? POLE, BEND_L);
  limbFrames(s.shoulderL, s.elbowL, s.handL, BEND_L, -1, b.upperArmL, b.foreArmL);
  placeHand(b.handR, s.handR, b.foreArmR, true, rig, planes, pose.palm);
  placeHand(b.handL, s.handL, b.foreArmL, false, rig, planes, pose.palmL ?? pose.palm);

  // Legs.
  const kneeR = pose.k ?? K_DEFAULT;
  bendDirection(s.hipR, s.kneeR, s.footR, kneeR, BEND_R);
  limbFrames(s.hipR, s.kneeR, s.footR, BEND_R, 1, b.thighR, b.shinR);
  placeFoot(b.footR, s.footR, b.shinR, BEND_R, rig, planes, pose.toe);
  mirrorInto(POLE, kneeR);
  bendDirection(s.hipL, s.kneeL, s.footL, pose.kl ?? POLE, BEND_L);
  limbFrames(s.hipL, s.kneeL, s.footL, BEND_L, 1, b.thighL, b.shinL);
  placeFoot(b.footL, s.footL, b.shinL, BEND_L, rig, planes, pose.toe && [pose.toe[0], pose.toe[1], -pose.toe[2]]);
}

/* ---------- joint angles ---------- */

export interface Angles {
  elbow: number;
  knee: number;
  hip: number;
  line: number;
}

const AV: Vec = [0, 0, 0];
const AW: Vec = [0, 0, 0];

function between(a: V, b: V): number {
  const l = len(a) * len(b);
  if (l < 1e-12) return 180;
  return (Math.acos(clamp(dot(a, b) / l, -1, 1)) * 180) / Math.PI;
}

/** Angle at b between the lines to a and c, in degrees. */
function angleAt(a: V, b: V, c: V): number {
  return between(sub(AV, a, b), sub(AW, c, b));
}

/**
 * Joint angles in degrees (180 = straight). Left and right: the more bent side counts, so a lunge
 * or a one arm exercise shows the working limb.
 */
export function jointAngles(s: Skeleton, out: Angles): Angles {
  out.elbow = Math.min(angleAt(s.shoulderR, s.elbowR, s.handR), angleAt(s.shoulderL, s.elbowL, s.handL));
  out.knee = Math.min(angleAt(s.hipR, s.kneeR, s.footR), angleAt(s.hipL, s.kneeL, s.footL));
  const trunk = sub(T_A, s.chest, s.pelvis);
  const hipR = between(trunk, sub(T_B, s.kneeR, s.hipR));
  const hipL = between(trunk, sub(T_B, s.kneeL, s.hipL));
  out.hip = Math.min(hipR, hipL);
  set(T_C, (s.footR[0] + s.footL[0]) / 2, (s.footR[1] + s.footL[1]) / 2, (s.footR[2] + s.footL[2]) / 2);
  out.line = angleAt(s.chest, s.pelvis, T_C);
  return out;
}

export const roundTo5 = (deg: number) => Math.round(deg / 5) * 5;

/** Smooths a joint angle and only changes the shown value in steps of 5 degrees with a dead band, so it does not flicker. */
export class AngleFilter {
  value = NaN;
  shown = NaN;
  update(raw: number, dtMs: number): number {
    if (!Number.isFinite(this.value)) {
      this.value = raw;
      this.shown = roundTo5(raw);
      return this.shown;
    }
    const k = 1 - Math.exp(-Math.max(0, dtMs) / 150);
    this.value += (raw - this.value) * k;
    if (Math.abs(this.value - this.shown) > 3.4) this.shown = roundTo5(this.value);
    return this.shown;
  }
  reset(): void {
    this.value = NaN;
    this.shown = NaN;
  }
}

/** Which angle readouts make sense for the working muscles. */
export type AngleKind = keyof Angles;

export function angleKinds(muscles: readonly Muscle[]): AngleKind[] {
  const has = (...m: Muscle[]) => m.some((x) => muscles.includes(x));
  const kinds: AngleKind[] = [];
  if (has('chest', 'triceps', 'shoulders', 'biceps')) kinds.push('elbow');
  if (has('quads', 'glutes', 'hamstrings')) kinds.push('knee', 'hip');
  if (has('abs', 'obliques', 'lowerback')) kinds.push('line');
  return kinds;
}

/* ---------- camera ---------- */

export type ViewName = 'side' | 'front' | 'top' | 'free';

export interface ViewTarget {
  yaw: number;
  pitch: number;
}

export const PITCH_MIN = -0.05;
export const PITCH_MAX = 1.45;
export const ZOOM_MIN = 0.55;
export const ZOOM_MAX = 1.4;

/** Default view: the yaw of the motion, as the flat figure always had. */
export function defaultView(motion: Motion): ViewTarget {
  return { yaw: ((motion.yaw ?? 20) * Math.PI) / 180, pitch: 0.16 };
}

/** Wraps an angle into -pi..pi. */
export const wrapPi = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** Yaw of a camera that looks at the figure from the side it faces (or from its head end when lying). */
export function frontYaw(motion: Motion): number {
  const rig = makeRig();
  const frame = motion.frames[0];
  if (!frame) return Math.PI / 2;
  solveRig(frame, skeleton(frame), supportPlanes(motion), rig);
  // The camera sits in the direction of (sin yaw, cos yaw) in the x/z plane.
  return Math.atan2(rig.heading[0], rig.heading[2]);
}

export function viewTargets(motion: Motion): Record<ViewName, ViewTarget> {
  const front = frontYaw(motion);
  return {
    side: { yaw: 0, pitch: 0.12 },
    front: { yaw: front, pitch: 0.12 },
    // Seen from above, the head end of the figure points up the screen.
    top: { yaw: wrapPi(front + Math.PI), pitch: PITCH_MAX },
    free: defaultView(motion),
  };
}

/** Frame independent exponential approach. */
export const approach = (current: number, target: number, dtMs: number, tauMs: number) =>
  current + (target - current) * (1 - Math.exp(-Math.max(0, dtMs) / tauMs));

export interface Sphere {
  c: Vec;
  r: number;
}

interface FitSet {
  pts: Vec[];
  pad: number[];
}

/** Every joint of the whole motion and the props with a radius, so no view cuts anything off. */
function gatherFit(motion: Motion, pads: { head: number; end: number; joint: number }): FitSet {
  const pts: Vec[] = [];
  const pad: number[] = [];
  const push = (p: V, w: number) => {
    pts.push([p[0], p[1], p[2]]);
    pad.push(w);
  };
  const samples = Math.max(48, motion.frames.length * 8);
  for (let i = 0; i < samples; i++) {
    const s = skeleton(poseAt(motion, (i / samples) * motion.ms));
    push(s.head, pads.head);
    for (const [k, v] of Object.entries(s)) if (k !== 'head') push(v, k.startsWith('hand') || k.startsWith('foot') ? pads.end : pads.joint);
  }
  for (const prop of motion.props ?? []) {
    switch (prop.type) {
      case 'box':
        for (const dx of [-1, 1]) for (const dz of [-1, 1]) for (const y of [0, prop.h]) push([prop.x + (dx * prop.w) / 2, y, (dz * (prop.d ?? 0.5)) / 2], 0.02);
        break;
      case 'wall':
        push([prop.x, 0, -0.7], 0.02);
        push([prop.x, 1.5, 0.7], 0.02);
        break;
      case 'bar':
        push([prop.x, prop.y, -0.75], 0.03);
        push([prop.x, prop.y, 0.75], 0.03);
        push([prop.x, 0, 0.75], 0.03);
        break;
      case 'rails':
        push([prop.x - 0.25, prop.y, -0.3], 0.03);
        push([prop.x + 0.25, prop.y, 0.3], 0.03);
        break;
      case 'band':
        push(prop.anchor, 0.05);
        break;
      case 'bike':
        push([-0.78, 0, 0], 0.05);
        push([1.0, 1.02, 0], 0.05);
        break;
      case 'rower':
        push([-0.72, 0.1, 0], 0.05);
        push([0.8, 0.5, 0], 0.05);
        break;
      case 'rope':
        push([0.5, 0.15, 0], 0.05);
        push([-0.5, 0.15, 0], 0.05);
        break;
      default:
        break;
    }
  }
  return { pts, pad };
}

/** Points with radius (x, y, z, r packed) that the camera has to keep in view: tighter than the sphere. */
export function fitPoints(motion: Motion): Float32Array {
  const { pts, pad } = gatherFit(motion, { head: 0.19, end: 0.2, joint: 0.12 });
  const out = new Float32Array(pts.length * 4);
  pts.forEach((p, i) => {
    out[i * 4] = p[0];
    out[i * 4 + 1] = p[1];
    out[i * 4 + 2] = p[2];
    out[i * 4 + 3] = pad[i]!;
  });
  return out;
}

/** Bounding sphere of the whole motion, all joints and the props, so no view cuts anything off. */
export function fitSphere(motion: Motion): Sphere {
  const { pts, pad } = gatherFit(motion, { head: 0.14, end: 0.2, joint: 0.1 });
  const lo: Vec = [Infinity, Infinity, Infinity];
  const hi: Vec = [-Infinity, -Infinity, -Infinity];
  pts.forEach((p, i) => {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, p[k]! - pad[i]! * 0.5);
      hi[k] = Math.max(hi[k]!, p[k]! + pad[i]! * 0.5);
    }
  });
  const c: Vec = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  let r = 0;
  pts.forEach((p, i) => {
    r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + pad[i]!);
  });
  return { c, r };
}

/** Bone lengths the skeleton keeps (arms, legs), for the checks. */
export const BONE_LENGTHS = { upperArm: BONES.upperArm, forearm: BONES.forearm, thigh: BONES.thigh, shin: BONES.shin };
