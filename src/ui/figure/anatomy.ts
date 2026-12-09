/**
 * Pure body model of the 3D exercise figure: bone frames derived from the solved skeleton, smooth
 * mesh data (lofted limbs, ellipsoids), muscle shapes, joint angles, view presets and the camera
 * fit. No DOM and no three.js in here, so a plain node script can check all of it
 * (scripts/simulate-figure.ts).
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

/** Half length of a torso segment, and the neck length: the meshes are modelled at these lengths. */
export const TORSO_HALF = 0.25;
export const NECK_NOMINAL = 0.2;

/** Y scale to apply to the mesh of a bone so it spans exactly its two joints. */
export function boneScale(id: BoneId, f: Frame): number {
  if (id === 'lower' || id === 'upper') return f.len / TORSO_HALF;
  if (id === 'neck') return f.len / NECK_NOMINAL;
  return 1;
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

function placeHand(h: Frame, wrist: V, fore: Frame, isRight: boolean, rig: Rig, planes: readonly Plane[]): void {
  // Free hand: fingers continue the forearm; palm towards the body, or forwards when reaching up.
  copy(FREE_FINGERS, fore.y);
  const k = isRight ? -1 : 1;
  set(INWARD, rig.right[0] * k, rig.right[1] * k, rig.right[2] * k);
  perp(FREE_PALM, fore.y[1] > 0.7 ? rig.heading : INWARD, FREE_FINGERS);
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
      const shift = clamp(plane.d + 0.012 - dot(plane.n, wrist), -0.05, 0.05) * weight;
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

function placeFoot(f: Frame, ankle: V, shin: Frame, bend: V, rig: Rig, planes: readonly Plane[]): void {
  // Neutral ankle: toes point along the knee cap direction, square to the shin.
  perp(TOE, bend, shin.y);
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
  placeHand(b.handR, s.handR, b.foreArmR, true, rig, planes);
  placeHand(b.handL, s.handL, b.foreArmL, false, rig, planes);

  // Legs.
  const kneeR = pose.k ?? K_DEFAULT;
  bendDirection(s.hipR, s.kneeR, s.footR, kneeR, BEND_R);
  limbFrames(s.hipR, s.kneeR, s.footR, BEND_R, 1, b.thighR, b.shinR);
  placeFoot(b.footR, s.footR, b.shinR, BEND_R, rig, planes);
  mirrorInto(POLE, kneeR);
  bendDirection(s.hipL, s.kneeL, s.footL, pose.kl ?? POLE, BEND_L);
  limbFrames(s.hipL, s.kneeL, s.footL, BEND_L, 1, b.thighL, b.shinL);
  placeFoot(b.footL, s.footL, b.shinL, BEND_L, rig, planes);
}

/* ---------- mesh data ---------- */

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  /** Per vertex tint (rgb), multiplied with the material colour. */
  colors: Float32Array;
  indices: Uint16Array;
}

/** One elliptic cross section of a lofted shape, in the plane of x (sideways) and z (front/back). */
export interface Section {
  y: number;
  rx: number;
  /** Radius towards +z (front of the limb). */
  rf: number;
  /** Radius towards -z (back of the limb). */
  rb: number;
  /** Offset of the section centre. */
  cz?: number;
}

export interface Profile {
  y: number[];
  rx: number[];
  rf: number[];
  rb: number[];
  cz: number[];
}

const profile = (rows: readonly (readonly number[])[]): Profile => ({
  y: rows.map((r) => r[0]!),
  rx: rows.map((r) => r[1]!),
  rf: rows.map((r) => r[2]!),
  rb: rows.map((r) => r[3]!),
  cz: rows.map((r) => r[4] ?? 0),
});

/** Cubic hermite through key values with finite difference tangents (smooth, no plateaus). */
function hermite(ys: readonly number[], vs: readonly number[], y: number): number {
  const n = ys.length;
  if (y <= ys[0]!) return vs[0]!;
  if (y >= ys[n - 1]!) return vs[n - 1]!;
  let i = 0;
  while (i < n - 2 && y > ys[i + 1]!) i++;
  const y0 = ys[i]!;
  const y1 = ys[i + 1]!;
  const h = y1 - y0;
  const t = (y - y0) / h;
  const tangent = (k: number) => {
    const a = Math.max(0, k - 1);
    const c = Math.min(n - 1, k + 1);
    return (vs[c]! - vs[a]!) / (ys[c]! - ys[a]!);
  };
  const m0 = tangent(i) * h;
  const m1 = tangent(i + 1) * h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * vs[i]! + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * vs[i + 1]! + (t3 - t2) * m1;
}

const SAMPLE: Section = { y: 0, rx: 0, rf: 0, rb: 0, cz: 0 };

export function sampleProfile(p: Profile, y: number, out: Section = SAMPLE): Section {
  out.y = y;
  out.rx = Math.max(0.002, hermite(p.y, p.rx, y));
  out.rf = Math.max(0.002, hermite(p.y, p.rf, y));
  out.rb = Math.max(0.002, hermite(p.y, p.rb, y));
  out.cz = hermite(p.y, p.cz, y);
  return out;
}

/** Evenly spaced sections of a profile between two heights. */
export function sections(p: Profile, y0: number, y1: number, count: number, shift = 0): Section[] {
  const out: Section[] = [];
  for (let i = 0; i < count; i++) {
    const y = y0 + ((y1 - y0) * i) / (count - 1);
    const s = sampleProfile(p, y, { y: 0, rx: 0, rf: 0, rb: 0, cz: 0 });
    s.y = y - shift;
    out.push(s);
  }
  return out;
}

/* Torso from the crotch (s = -0.15) over the pelvis (s = 0), waist and ribcage up to the base of the neck. */
const TORSO = profile([
  [-0.15, 0.03, 0.03, 0.034],
  [-0.13, 0.08, 0.058, 0.066],
  [-0.1, 0.13, 0.082, 0.092],
  [-0.05, 0.16, 0.098, 0.108],
  [0.0, 0.168, 0.104, 0.116],
  [0.06, 0.158, 0.098, 0.102],
  [0.12, 0.146, 0.093, 0.092],
  [0.19, 0.136, 0.09, 0.088],
  [0.25, 0.142, 0.094, 0.09],
  [0.31, 0.16, 0.108, 0.092],
  [0.37, 0.174, 0.118, 0.096],
  [0.43, 0.178, 0.11, 0.096],
  [0.475, 0.17, 0.092, 0.09],
  [0.505, 0.138, 0.074, 0.08],
  [0.53, 0.082, 0.058, 0.064],
  [0.548, 0.054, 0.05, 0.054],
  [0.558, 0.034, 0.034, 0.036],
]);
const UPPER_ARM = profile([
  [-0.02, 0.03, 0.03, 0.03],
  [0.0, 0.046, 0.048, 0.046],
  [0.05, 0.05, 0.052, 0.048],
  [0.11, 0.048, 0.054, 0.048],
  [0.18, 0.042, 0.046, 0.044],
  [0.25, 0.036, 0.038, 0.036],
  [0.3, 0.033, 0.034, 0.033],
  [0.315, 0.026, 0.026, 0.026],
]);
const FOREARM = profile([
  [-0.015, 0.026, 0.026, 0.026],
  [0.0, 0.034, 0.036, 0.034],
  [0.06, 0.037, 0.04, 0.036],
  [0.13, 0.034, 0.036, 0.033],
  [0.21, 0.028, 0.029, 0.027],
  [0.275, 0.024, 0.025, 0.023],
  [0.295, 0.023, 0.023, 0.023],
]);
const THIGH = profile([
  [-0.03, 0.07, 0.074, 0.074],
  [0.0, 0.085, 0.088, 0.088],
  [0.07, 0.089, 0.093, 0.093],
  [0.15, 0.086, 0.092, 0.089],
  [0.25, 0.076, 0.083, 0.079],
  [0.34, 0.063, 0.069, 0.065],
  [0.41, 0.055, 0.057, 0.056],
  [0.43, 0.053, 0.054, 0.053],
  [0.445, 0.04, 0.04, 0.04],
]);
const SHIN = profile([
  [-0.01, 0.05, 0.052, 0.054],
  [0.0, 0.054, 0.056, 0.058],
  [0.06, 0.054, 0.054, 0.062],
  [0.14, 0.051, 0.05, 0.068],
  [0.22, 0.045, 0.044, 0.057],
  [0.32, 0.037, 0.037, 0.04],
  [0.4, 0.032, 0.032, 0.032],
  [0.43, 0.03, 0.03, 0.03],
  [0.445, 0.026, 0.026, 0.026],
]);
const NECK = profile([
  [0.0, 0.054, 0.052, 0.058],
  [0.08, 0.049, 0.047, 0.052],
  [0.16, 0.047, 0.047, 0.047],
  [0.2, 0.046, 0.046, 0.046],
]);
/* Hand: x across the palm, +z back of the hand, -z palm. */
const HAND = profile([
  [-0.01, 0.02, 0.012, 0.012],
  [0.0, 0.024, 0.014, 0.013],
  [0.03, 0.034, 0.016, 0.014],
  [0.075, 0.038, 0.015, 0.013],
  [0.1, 0.035, 0.013, 0.012],
  [0.14, 0.031, 0.011, 0.01],
  [0.168, 0.023, 0.009, 0.008],
  [0.18, 0.012, 0.005, 0.005],
  [0.186, 0.004, 0.002, 0.002],
]);
/* Shoe: heel at y < 0, toes at y > 0, +z is the top of the foot, the sole lies at z = -0.06. */
const FOOT = profile([
  [-0.072, 0.018, 0.02, 0.02, -0.03],
  [-0.058, 0.032, 0.036, 0.036, -0.022],
  [-0.027, 0.038, 0.04, 0.04, -0.02],
  [0.0, 0.04, 0.042, 0.042, -0.018],
  [0.046, 0.044, 0.035, 0.035, -0.025],
  [0.101, 0.047, 0.028, 0.028, -0.032],
  [0.147, 0.045, 0.022, 0.022, -0.038],
  [0.179, 0.036, 0.017, 0.017, -0.043],
  [0.195, 0.02, 0.011, 0.011, -0.049],
  [0.202, 0.008, 0.005, 0.005, -0.055],
]);

/**
 * Loft: a smooth tube through elliptic sections (y up, sections in the x/z plane, azimuth 0 = +z).
 * Rings wrap around without a seam; normals are smoothed over the whole surface. Ends get flat caps.
 */
export function loft(secs: readonly Section[], radial: number, tint = 1, capStart = true, capEnd = true): MeshData {
  const n = secs.length;
  const ring = n * radial;
  const capVerts = (capStart ? radial + 1 : 0) + (capEnd ? radial + 1 : 0);
  const total = ring + capVerts;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3).fill(tint);
  const idx: number[] = [];
  const at = (i: number, j: number) => i * radial + (j % radial);
  for (let i = 0; i < n; i++) {
    const sec = secs[i]!;
    for (let j = 0; j < radial; j++) {
      const phi = (j / radial) * Math.PI * 2;
      const c = Math.cos(phi);
      const r = c >= 0 ? sec.rf : sec.rb;
      const k = (i * radial + j) * 3;
      positions[k] = sec.rx * Math.sin(phi);
      positions[k + 1] = sec.y;
      positions[k + 2] = (sec.cz ?? 0) + r * c;
    }
  }
  const addNormal = (a: number, b: number, c: number) => {
    const ax = positions[b * 3]! - positions[a * 3]!;
    const ay = positions[b * 3 + 1]! - positions[a * 3 + 1]!;
    const az = positions[b * 3 + 2]! - positions[a * 3 + 2]!;
    const bx = positions[c * 3]! - positions[a * 3]!;
    const by = positions[c * 3 + 1]! - positions[a * 3 + 1]!;
    const bz = positions[c * 3 + 2]! - positions[a * 3 + 2]!;
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    for (const v of [a, b, c]) {
      normals[v * 3] = normals[v * 3]! + nx;
      normals[v * 3 + 1] = normals[v * 3 + 1]! + ny;
      normals[v * 3 + 2] = normals[v * 3 + 2]! + nz;
    }
  };
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = at(i, j);
      const b = at(i, j + 1);
      const c = at(i + 1, j);
      const d = at(i + 1, j + 1);
      idx.push(a, b, c, b, d, c);
      addNormal(a, b, c);
      addNormal(b, d, c);
    }
  }
  for (let v = 0; v < ring; v++) {
    const l = Math.hypot(normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!);
    if (l > 1e-12) {
      normals[v * 3] = normals[v * 3]! / l;
      normals[v * 3 + 1] = normals[v * 3 + 1]! / l;
      normals[v * 3 + 2] = normals[v * 3 + 2]! / l;
    } else {
      normals[v * 3 + 1] = 1;
    }
  }
  let next = ring;
  const cap = (secIndex: number, up: boolean) => {
    const sec = secs[secIndex]!;
    const centre = next++;
    positions[centre * 3] = 0;
    positions[centre * 3 + 1] = sec.y;
    positions[centre * 3 + 2] = sec.cz ?? 0;
    normals[centre * 3 + 1] = up ? 1 : -1;
    const first = next;
    for (let j = 0; j < radial; j++) {
      const v = next++;
      const src = at(secIndex, j);
      positions[v * 3] = positions[src * 3]!;
      positions[v * 3 + 1] = positions[src * 3 + 1]!;
      positions[v * 3 + 2] = positions[src * 3 + 2]!;
      normals[v * 3 + 1] = up ? 1 : -1;
    }
    for (let j = 0; j < radial; j++) {
      const a = first + j;
      const b = first + ((j + 1) % radial);
      if (up) idx.push(centre, a, b);
      else idx.push(centre, b, a);
    }
  };
  if (capStart) cap(0, false);
  if (capEnd) cap(n - 1, true);
  return { positions, normals, colors, indices: Uint16Array.from(idx) };
}

/** Rotation matrix R = Ry * Rx * Rz (row major 3x3). */
export function rotMatrix(rx: number, ry: number, rz: number): number[] {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  // Rx * Rz
  const a = [cz, -sz, 0, cx * sz, cx * cz, -sx, sx * sz, sx * cz, cx];
  // Ry * (Rx * Rz)
  return [
    cy * a[0]! + sy * a[6]!,
    cy * a[1]! + sy * a[7]!,
    cy * a[2]! + sy * a[8]!,
    a[3]!,
    a[4]!,
    a[5]!,
    -sy * a[0]! + cy * a[6]!,
    -sy * a[1]! + cy * a[7]!,
    -sy * a[2]! + cy * a[8]!,
  ];
}

/** Ellipsoid with semi axes r, rotated by the Euler angles and moved to c. Analytic normals. */
export function ellipsoid(c: V, r: V, rot: V = [0, 0, 0], tint = 1, wSeg = 14, hSeg = 10): MeshData {
  const cols = wSeg + 1;
  const rows = hSeg + 1;
  const positions = new Float32Array(cols * rows * 3);
  const normals = new Float32Array(cols * rows * 3);
  const colors = new Float32Array(cols * rows * 3).fill(tint);
  const m = rotMatrix(rot[0], rot[1], rot[2]);
  const apply = (x: number, y: number, z: number): [number, number, number] => [
    m[0]! * x + m[1]! * y + m[2]! * z,
    m[3]! * x + m[4]! * y + m[5]! * z,
    m[6]! * x + m[7]! * y + m[8]! * z,
  ];
  for (let iy = 0; iy < rows; iy++) {
    const theta = (iy / hSeg) * Math.PI;
    for (let ix = 0; ix < cols; ix++) {
      const phi = (ix / wSeg) * Math.PI * 2;
      const ux = -Math.cos(phi) * Math.sin(theta);
      const uy = Math.cos(theta);
      const uz = Math.sin(phi) * Math.sin(theta);
      const k = (iy * cols + ix) * 3;
      const p = apply(ux * r[0], uy * r[1], uz * r[2]);
      positions[k] = c[0] + p[0];
      positions[k + 1] = c[1] + p[1];
      positions[k + 2] = c[2] + p[2];
      const n = apply(ux / r[0], uy / r[1], uz / r[2]);
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      normals[k] = n[0] / l;
      normals[k + 1] = n[1] / l;
      normals[k + 2] = n[2] / l;
    }
  }
  const idx: number[] = [];
  for (let iy = 0; iy < hSeg; iy++) {
    for (let ix = 0; ix < wSeg; ix++) {
      const a = iy * cols + ix + 1;
      const b = iy * cols + ix;
      const cc = (iy + 1) * cols + ix;
      const d = (iy + 1) * cols + ix + 1;
      if (iy !== 0) idx.push(a, b, d);
      if (iy !== hSeg - 1) idx.push(b, cc, d);
    }
  }
  return { positions, normals, colors, indices: Uint16Array.from(idx) };
}

export function merge(parts: readonly MeshData[]): MeshData {
  let verts = 0;
  let tris = 0;
  for (const p of parts) {
    verts += p.positions.length / 3;
    tris += p.indices.length;
  }
  const positions = new Float32Array(verts * 3);
  const normals = new Float32Array(verts * 3);
  const colors = new Float32Array(verts * 3);
  const indices = new Uint16Array(tris);
  let v = 0;
  let t = 0;
  for (const p of parts) {
    positions.set(p.positions, v * 3);
    normals.set(p.normals, v * 3);
    colors.set(p.colors, v * 3);
    for (let i = 0; i < p.indices.length; i++) indices[t + i] = p.indices[i]! + v;
    v += p.positions.length / 3;
    t += p.indices.length;
  }
  return { positions, normals, colors, indices };
}

/* ---------- body meshes (modelled in the local frame of each bone) ---------- */

const JOINT_TINT = 0.8;

export interface BodyMeshes {
  lower: MeshData;
  upper: MeshData;
  neck: MeshData;
  head: MeshData;
  upperArm: MeshData;
  foreArm: MeshData;
  handR: MeshData;
  handL: MeshData;
  thigh: MeshData;
  shin: MeshData;
  foot: MeshData;
}

function handMesh(right: boolean): MeshData {
  // Right hand: the thumb sits at local -x, left hand at +x (mirror image).
  const k = right ? -1 : 1;
  return merge([
    loft(sections(HAND, -0.01, 0.186, 11), 12, 1, true, true),
    ellipsoid([k * 0.043, 0.06, -0.003], [0.013, 0.04, 0.012], [0, 0, -k * 0.5], 1, 10, 8),
  ]);
}

export function buildBodyMeshes(): BodyMeshes {
  const torsoRadial = 22;
  const limbRadial = 14;
  return {
    lower: loft(sections(TORSO, -0.15, 0.31, 20, 0), torsoRadial, 1, true, true),
    upper: loft(sections(TORSO, 0.19, 0.558, 18, TORSO_HALF), torsoRadial, 1, true, true),
    neck: loft(sections(NECK, 0, 0.2, 5), limbRadial, 1, true, true),
    head: merge([
      ellipsoid([0, 0.005, -0.005], [0.077, 0.092, 0.092], [0, 0, 0], 1, 20, 14),
      ellipsoid([0, -0.05, 0.026], [0.052, 0.044, 0.06], [0, 0, 0], 1, 14, 10),
      ellipsoid([0, -0.008, 0.092], [0.012, 0.02, 0.019], [-0.35, 0, 0], 1, 10, 8),
      ellipsoid([0, 0.026, 0.076], [0.058, 0.014, 0.022], [0, 0, 0], 1, 12, 8),
      ellipsoid([0.076, -0.004, -0.008], [0.01, 0.026, 0.018], [0, 0, 0], 0.95, 8, 6),
      ellipsoid([-0.076, -0.004, -0.008], [0.01, 0.026, 0.018], [0, 0, 0], 0.95, 8, 6),
    ]),
    upperArm: merge([
      loft(sections(UPPER_ARM, -0.02, 0.315, 10), limbRadial, 1, true, true),
      ellipsoid([0, 0, 0], [0.054, 0.054, 0.054], [0, 0, 0], JOINT_TINT, 14, 10),
      ellipsoid([0, 0.3, 0], [0.039, 0.039, 0.039], [0, 0, 0], JOINT_TINT, 12, 8),
    ]),
    foreArm: merge([
      loft(sections(FOREARM, -0.015, 0.295, 9), limbRadial, 1, true, true),
      ellipsoid([0, 0.29, 0], [0.027, 0.027, 0.027], [0, 0, 0], JOINT_TINT, 10, 8),
    ]),
    handR: handMesh(true),
    handL: handMesh(false),
    thigh: merge([
      loft(sections(THIGH, -0.03, 0.445, 12), limbRadial, 1, true, true),
      ellipsoid([0, 0, 0], [0.082, 0.082, 0.082], [0, 0, 0], JOINT_TINT, 14, 10),
      ellipsoid([0, 0.43, 0], [0.058, 0.058, 0.058], [0, 0, 0], JOINT_TINT, 14, 10),
    ]),
    shin: merge([
      loft(sections(SHIN, -0.01, 0.445, 12), limbRadial, 1, true, true),
      ellipsoid([0, 0.43, 0], [0.04, 0.04, 0.04], [0, 0, 0], JOINT_TINT, 12, 8),
    ]),
    foot: loft(sections(FOOT, -0.072, 0.202, 10), 12, 0.92, true, true),
  };
}

/* ---------- muscles ---------- */

export type PartBone = 'lower' | 'upper' | 'upperArm' | 'thigh' | 'shin';

/** Which rig bones carry a part of the given kind. */
export const PART_BONES: Record<PartBone, readonly BoneId[]> = {
  lower: ['lower'],
  upper: ['upper'],
  upperArm: ['upperArmR', 'upperArmL'],
  thigh: ['thighR', 'thighL'],
  shin: ['shinR', 'shinL'],
};

const PART_PROFILE: Record<PartBone, Profile> = { lower: TORSO, upper: TORSO, upperArm: UPPER_ARM, thigh: THIGH, shin: SHIN };
/** Torso heights are given along the whole spine; the upper bone starts half way up. */
const PART_SHIFT: Record<PartBone, number> = { lower: 0, upper: TORSO_HALF, upperArm: 0, thigh: 0, shin: 0 };

export interface MusclePart {
  muscle: Muscle;
  bone: PartBone;
  /** Height along the profile and azimuth around it (0 front, +-pi/2 sides, pi back). */
  s?: number;
  az?: number;
  /** Semi axes: across, along the bone, out of the surface. */
  r: V;
  /** How far the shape pokes out of the surface. */
  bulge?: number;
  /** Top of the shape leans away from the middle line by this angle. */
  lean?: number;
  /** Free placement in bone coordinates instead of s/az. */
  c?: V;
}

const mirrorPart = (p: MusclePart): MusclePart => ({ ...p, az: -(p.az ?? 0) });
const pair = (p: MusclePart): MusclePart[] => [p, mirrorPart(p)];

export const MUSCLE_PARTS: Record<Muscle, MusclePart[]> = {
  chest: [...pair({ muscle: 'chest', bone: 'upper', s: 0.375, az: 0.62, r: [0.074, 0.06, 0.042], bulge: 0.01 })],
  back: [
    ...pair({ muscle: 'back', bone: 'upper', s: 0.31, az: Math.PI - 0.95, r: [0.06, 0.12, 0.03], bulge: 0.01, lean: 0.28 }),
    { muscle: 'back', bone: 'upper', s: 0.455, az: Math.PI, r: [0.085, 0.075, 0.026], bulge: 0.008 },
  ],
  shoulders: [{ muscle: 'shoulders', bone: 'upperArm', c: [0, 0.045, 0], r: [0.058, 0.072, 0.058] }],
  triceps: [
    { muscle: 'triceps', bone: 'upperArm', s: 0.13, az: Math.PI, r: [0.03, 0.095, 0.028], bulge: 0.009 },
    ...pair({ muscle: 'triceps', bone: 'upperArm', s: 0.1, az: Math.PI - 0.55, r: [0.026, 0.07, 0.024], bulge: 0.008 }),
  ],
  biceps: [{ muscle: 'biceps', bone: 'upperArm', s: 0.12, az: 0, r: [0.03, 0.082, 0.028], bulge: 0.009 }],
  abs: [
    ...pair({ muscle: 'abs', bone: 'lower', s: 0.085, az: 0.24, r: [0.03, 0.03, 0.016], bulge: 0.007 }),
    ...pair({ muscle: 'abs', bone: 'lower', s: 0.155, az: 0.24, r: [0.03, 0.03, 0.016], bulge: 0.007 }),
    ...pair({ muscle: 'abs', bone: 'lower', s: 0.225, az: 0.24, r: [0.03, 0.03, 0.016], bulge: 0.007 }),
  ],
  obliques: [...pair({ muscle: 'obliques', bone: 'lower', s: 0.15, az: 1.0, r: [0.04, 0.085, 0.026], bulge: 0.008 })],
  lowerback: [...pair({ muscle: 'lowerback', bone: 'lower', s: 0.11, az: Math.PI - 0.3, r: [0.03, 0.095, 0.024], bulge: 0.008 })],
  glutes: [...pair({ muscle: 'glutes', bone: 'lower', s: -0.035, az: Math.PI - 0.7, r: [0.07, 0.072, 0.05], bulge: 0.014 })],
  hipflexors: [
    ...pair({ muscle: 'hipflexors', bone: 'lower', s: -0.045, az: 0.55, r: [0.036, 0.045, 0.026], bulge: 0.006 }),
    { muscle: 'hipflexors', bone: 'thigh', s: 0.045, az: 0, r: [0.04, 0.055, 0.034], bulge: 0.008 },
  ],
  quads: [
    { muscle: 'quads', bone: 'thigh', s: 0.22, az: 0, r: [0.044, 0.15, 0.04], bulge: 0.01 },
    ...pair({ muscle: 'quads', bone: 'thigh', s: 0.27, az: 0.85, r: [0.04, 0.125, 0.034], bulge: 0.008 }),
  ],
  hamstrings: [...pair({ muscle: 'hamstrings', bone: 'thigh', s: 0.22, az: Math.PI - 0.38, r: [0.036, 0.14, 0.032], bulge: 0.009 })],
  calves: [
    ...pair({ muscle: 'calves', bone: 'shin', s: 0.13, az: Math.PI - 0.28, r: [0.03, 0.085, 0.03], bulge: 0.01 }),
    { muscle: 'calves', bone: 'shin', s: 0.25, az: Math.PI, r: [0.03, 0.07, 0.022], bulge: 0.006 },
  ],
  cardio: [],
};

export interface PartShape {
  c: Vec;
  r: Vec;
  rot: Vec;
}

/** Centre, semi axes and rotation of a muscle part in the local frame of its bone. */
export function partShape(part: MusclePart): PartShape {
  const r: Vec = [part.r[0], part.r[1], part.r[2]];
  if (part.c) return { c: [part.c[0], part.c[1], part.c[2]], r, rot: [0, 0, 0] };
  const p = PART_PROFILE[part.bone];
  const sec = sampleProfile(p, part.s ?? 0, { y: 0, rx: 0, rf: 0, rb: 0, cz: 0 });
  const az = part.az ?? 0;
  const sinA = Math.sin(az);
  const cosA = Math.cos(az);
  const rz = cosA >= 0 ? sec.rf : sec.rb;
  const cz = sec.cz ?? 0;
  let nx = sinA / sec.rx;
  let nz = cosA / rz;
  const nl = Math.hypot(nx, nz) || 1;
  nx /= nl;
  nz /= nl;
  const inset = r[2] - (part.bulge ?? 0.008);
  const px = sec.rx * sinA - nx * inset;
  const pz = cz + rz * cosA - nz * inset;
  const psi = Math.atan2(nx, nz);
  // Positive lean tilts the top of the shape away from the middle line.
  const side = Math.abs(sinA) > 1e-3 ? Math.sign(sinA) : 0;
  const tilt = -(part.lean ?? 0) * Math.sign(Math.cos(psi) || 1) * side;
  return { c: [px, sec.y - PART_SHIFT[part.bone], pz], r, rot: [0, psi, tilt] };
}

export interface MuscleMesh {
  muscle: Muscle;
  bone: PartBone;
  data: MeshData;
}

/** One merged mesh for every (muscle, bone kind) pair. */
export function buildMuscleMeshes(): MuscleMesh[] {
  const groups = new Map<string, { muscle: Muscle; bone: PartBone; parts: MeshData[] }>();
  for (const list of Object.values(MUSCLE_PARTS)) {
    for (const part of list) {
      const shape = partShape(part);
      const key = `${part.muscle}/${part.bone}`;
      let g = groups.get(key);
      if (!g) {
        g = { muscle: part.muscle, bone: part.bone, parts: [] };
        groups.set(key, g);
      }
      g.parts.push(ellipsoid(shape.c, shape.r, shape.rot, 1, 12, 9));
    }
  }
  return [...groups.values()].map((g) => ({ muscle: g.muscle, bone: g.bone, data: merge(g.parts) }));
}

/** Centre of a part in the world: used by the checks to see on which side of the body a muscle sits. */
export function partWorldCentre(part: MusclePart, frame: Frame, sy: number, out: Vec): Vec {
  const c = partShape(part).c;
  return set(
    out,
    frame.o[0] + frame.x[0] * c[0] + frame.y[0] * c[1] * sy + frame.z[0] * c[2],
    frame.o[1] + frame.x[1] * c[0] + frame.y[1] * c[1] * sy + frame.z[1] * c[2],
    frame.o[2] + frame.x[2] * c[0] + frame.y[2] * c[1] * sy + frame.z[2] * c[2],
  );
}

/** Distance of the centre of a part from the surface of its bone profile along the surface normal (positive: outside). */
export function partDepth(part: MusclePart): number {
  if (part.c) return -1;
  const shape = partShape(part);
  const p = PART_PROFILE[part.bone];
  const sec = sampleProfile(p, shape.c[1] + PART_SHIFT[part.bone], { y: 0, rx: 0, rf: 0, rb: 0, cz: 0 });
  const az = part.az ?? 0;
  const rz = Math.cos(az) >= 0 ? sec.rf : sec.rb;
  // Inside-ness of the centre in terms of the ellipse equation: below 1 is inside.
  const ex = shape.c[0] / sec.rx;
  const ez = (shape.c[2] - (sec.cz ?? 0)) / rz;
  return Math.hypot(ex, ez) - 1;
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

/** Bounding sphere of the whole motion, all joints and the props, so no view cuts anything off. */
export function fitSphere(motion: Motion): Sphere {
  const pts: Vec[] = [];
  const pad: number[] = [];
  const push = (p: V, w: number) => {
    pts.push([p[0], p[1], p[2]]);
    pad.push(w);
  };
  const samples = Math.max(48, motion.frames.length * 8);
  for (let i = 0; i < samples; i++) {
    const s = skeleton(poseAt(motion, (i / samples) * motion.ms));
    push(s.head, 0.14);
    for (const [k, v] of Object.entries(s)) if (k !== 'head') push(v, k.startsWith('hand') || k.startsWith('foot') ? 0.2 : 0.1);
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
