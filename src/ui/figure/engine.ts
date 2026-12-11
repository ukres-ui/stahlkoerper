/** Solves the skeleton from a pose (two bone IK) and projects it for drawing. */
import type { Muscle } from '../../domain/exercises';
import type { Motion, Pose, V } from './poses';

export type Vec = [number, number, number];

const add = (a: V, b: V): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V): Vec => {
  const l = len(a);
  return l > 1e-6 ? mul(a, 1 / l) : [0, 1, 0];
};
const lerp = (a: V, b: V, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mirror = (a: V): Vec => [a[0], a[1], -a[2]];

export const BONES = {
  upperArm: 0.3,
  forearm: 0.29,
  thigh: 0.43,
  shin: 0.43,
  shoulderHalf: 0.19,
  hipHalf: 0.1,
  neck: 0.2,
};

/** Joint between root and target with the given bone lengths, bending towards `pole`. */
function solve(root: V, target: V, a: number, b: number, pole: V): { joint: Vec; end: Vec } {
  const offset = sub(target, root);
  const distance = len(offset);
  const d = Math.min(a + b - 0.002, Math.max(Math.abs(a - b) + 0.002, distance));
  const n = norm(offset);
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  let perp = sub(pole, mul(n, dot(pole, n)));
  if (len(perp) < 1e-4) perp = sub([0, 0, 1], mul(n, n[2]));
  const joint = add(add(root, mul(n, a * cos)), mul(norm(perp), a * sin));
  return { joint, end: add(root, mul(n, d)) };
}

export interface Skeleton {
  pelvis: Vec;
  mid: Vec;
  chest: Vec;
  head: Vec;
  shoulderR: Vec;
  shoulderL: Vec;
  elbowR: Vec;
  elbowL: Vec;
  handR: Vec;
  handL: Vec;
  hipR: Vec;
  hipL: Vec;
  kneeR: Vec;
  kneeL: Vec;
  footR: Vec;
  footL: Vec;
}

export function skeleton(pose: Pose): Skeleton {
  const pelvis: Vec = [...pose.p];
  const chest: Vec = [...pose.c];
  const spine = norm(sub(chest, pelvis));
  const mid = add(lerp(pelvis, chest, 0.5), pose.bend ?? [0, 0, 0]);
  const head = add(add(chest, mul(spine, BONES.neck)), pose.hd ?? [0, 0, 0]);
  const side = norm(pose.side ?? [0, 0, 1]);
  const hipSide = norm(pose.hipSide ?? [0, 0, 1]);
  const lift: Vec = [0, pose.lift ?? 0, 0];
  const shoulderR = add(add(chest, mul(side, BONES.shoulderHalf)), lift);
  const shoulderL = add(add(chest, mul(side, -BONES.shoulderHalf)), lift);
  const hipR = add(pelvis, mul(hipSide, BONES.hipHalf));
  const hipL = add(pelvis, mul(hipSide, -BONES.hipHalf));
  const elbowPole = pose.e ?? [-1, 0, 0.3];
  const kneePole = pose.k ?? [1, 0, 0];
  const armR = solve(shoulderR, pose.h, BONES.upperArm, BONES.forearm, elbowPole);
  const armL = solve(shoulderL, pose.hl ?? mirror(pose.h), BONES.upperArm, BONES.forearm, pose.el ?? mirror(elbowPole));
  const legR = solve(hipR, pose.f, BONES.thigh, BONES.shin, kneePole);
  const legL = solve(hipL, pose.fl ?? mirror(pose.f), BONES.thigh, BONES.shin, pose.kl ?? mirror(kneePole));
  return {
    pelvis,
    mid,
    chest,
    head,
    shoulderR,
    shoulderL,
    elbowR: armR.joint,
    elbowL: armL.joint,
    handR: armR.end,
    handL: armL.end,
    hipR,
    hipL,
    kneeR: legR.joint,
    kneeL: legL.joint,
    footR: legR.end,
    footL: legL.end,
  };
}

const ZERO: Vec = [0, 0, 0];

function mix(a: Pose, b: Pose, t: number): Pose {
  const opt = (x: V | undefined, y: V | undefined, fx: V, fy: V) => (x || y ? lerp(x ?? fx, y ?? fy, t) : undefined);
  const hl = (p: Pose) => p.hl ?? mirror(p.h);
  const fl = (p: Pose) => p.fl ?? mirror(p.f);
  const e = (p: Pose) => p.e ?? ([-1, 0, 0.3] as V);
  const k = (p: Pose) => p.k ?? ([1, 0, 0] as V);
  return {
    p: lerp(a.p, b.p, t),
    c: lerp(a.c, b.c, t),
    h: lerp(a.h, b.h, t),
    hl: lerp(hl(a), hl(b), t),
    f: lerp(a.f, b.f, t),
    fl: lerp(fl(a), fl(b), t),
    e: lerp(e(a), e(b), t),
    el: lerp(a.el ?? mirror(e(a)), b.el ?? mirror(e(b)), t),
    k: lerp(k(a), k(b), t),
    kl: lerp(a.kl ?? mirror(k(a)), b.kl ?? mirror(k(b)), t),
    bend: opt(a.bend, b.bend, ZERO, ZERO),
    hd: opt(a.hd, b.hd, ZERO, ZERO),
    side: opt(a.side, b.side, [0, 0, 1], [0, 0, 1]),
    hipSide: opt(a.hipSide, b.hipSide, [0, 0, 1], [0, 0, 1]),
    // Left out when neither frame sets them, so the renderer keeps its own default.
    palm: a.palm || b.palm ? lerp(a.palm ?? b.palm!, b.palm ?? a.palm!, t) : undefined,
    palmL: a.palmL || b.palmL ? lerp(a.palmL ?? b.palmL!, b.palmL ?? a.palmL!, t) : undefined,
    toe: a.toe || b.toe ? lerp(a.toe ?? [1, 0, 0], b.toe ?? [1, 0, 0], t) : undefined,
    lift: (a.lift ?? 0) + ((b.lift ?? 0) - (a.lift ?? 0)) * t,
  };
}

/** Offset between a joint and a target, turned from its direction in one frame to that in the other. */
function turn(a: V, b: V, t: number): Vec {
  const la = len(a);
  const lb = len(b);
  const na = norm(a);
  const nb = norm(b);
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(na, nb))));
  if (angle < 1e-3 || angle > Math.PI - 1e-3) return lerp(a, b, t);
  const dir = add(mul(na, Math.sin((1 - t) * angle)), mul(nb, Math.sin(t * angle)));
  return mul(norm(dir), la + (lb - la) * t);
}

/** Like mix, but trunk, hands and feet travel on arcs around hips and shoulders. */
function swing(a: Pose, b: Pose, t: number): Pose {
  const pose = mix(a, b, t);
  const sa = skeleton(a);
  const sb = skeleton(b);
  const c = add(pose.p, turn(sub(a.c, a.p), sub(b.c, b.p), t));
  const s = skeleton({ ...pose, c });
  /** A target that does not move stays put (planted hands and feet). */
  const reach = (root: Vec, ra: Vec, rb: Vec, ta: V, tb: V): V => (len(sub(ta, tb)) < 1e-4 ? ta : add(root, turn(sub(ta, ra), sub(tb, rb), t)));
  return {
    ...pose,
    c,
    h: reach(s.shoulderR, sa.shoulderR, sb.shoulderR, a.h, b.h),
    hl: reach(s.shoulderL, sa.shoulderL, sb.shoulderL, a.hl ?? mirror(a.h), b.hl ?? mirror(b.h)),
    f: reach(s.hipR, sa.hipR, sb.hipR, a.f, b.f),
    fl: reach(s.hipL, sa.hipL, sb.hipL, a.fl ?? mirror(a.f), b.fl ?? mirror(b.f)),
  };
}

const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;

/** Pose at a point in time of the looping motion. */
export function poseAt(motion: Motion, timeMs: number): Pose {
  const n = motion.frames.length;
  const phase = ((timeMs % motion.ms) + motion.ms) % motion.ms;
  let position = (phase / motion.ms) * n;
  if (motion.pace) {
    let left = (phase / motion.ms) * motion.pace.reduce((sum, part) => sum + part, 0);
    let i = 0;
    while (i < n - 1 && left >= motion.pace[i]!) left -= motion.pace[i++]!;
    position = i + left / motion.pace[i]!;
  }
  const index = Math.floor(position) % n;
  const between = motion.arc ? swing : mix;
  const t = position - Math.floor(position);
  // Passing through every second frame: speed up into it, slow down after it.
  const eased = !motion.through ? ease(t) : index % 2 ? Math.sin((Math.PI * t) / 2) : 1 - Math.cos((Math.PI * t) / 2);
  return between(motion.frames[index]!, motion.frames[(index + 1) % n]!, eased);
}

export interface Camera {
  yaw: number;
  pitch: number;
}

export interface Projected {
  x: number;
  y: number;
  /** Larger is nearer to the viewer. */
  depth: number;
}

export function project(point: V, camera: Camera): Projected {
  const cy = Math.cos(camera.yaw);
  const sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch);
  const sp = Math.sin(camera.pitch);
  // yaw 0 looks along -z: x to the right, y up.
  const x = point[0] * cy - point[2] * sy;
  const z = point[0] * sy + point[2] * cy;
  const y = point[1] * cp - z * sp;
  const depth = point[1] * sp + z * cp;
  return { x, y: -y, depth };
}

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Screen bounds of the whole motion, so the figure does not jump while moving. */
export function bounds(motion: Motion, camera: Camera): Bounds {
  const b: Bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const include = (p: V, pad: number) => {
    const s = project(p, camera);
    b.minX = Math.min(b.minX, s.x - pad);
    b.maxX = Math.max(b.maxX, s.x + pad);
    b.minY = Math.min(b.minY, s.y - pad);
    b.maxY = Math.max(b.maxY, s.y + pad);
  };
  for (const frame of motion.frames) {
    const s = skeleton(frame);
    for (const joint of Object.values(s)) include(joint, 0.09);
    include(s.head, 0.16);
  }
  for (const prop of motion.props ?? []) {
    if (prop.type === 'bar' || prop.type === 'rails') include([prop.x, prop.y + 0.06, 0], 0.05);
    if (prop.type === 'box') include([prop.x, 0, 0], prop.w / 2);
  }
  include([(b.minX + b.maxX) / 2, 0, 0], 0.02);
  return b;
}

export type SegmentName =
  | 'torsoUpper'
  | 'torsoLower'
  | 'hips'
  | 'shoulders'
  | 'upperArmR'
  | 'upperArmL'
  | 'foreArmR'
  | 'foreArmL'
  | 'thighR'
  | 'thighL'
  | 'shinR'
  | 'shinL';

export interface Segment {
  name: SegmentName;
  from: Vec;
  to: Vec;
  width: number;
  /** -1 far side, 0 middle, 1 near side limb. */
  side: -1 | 0 | 1;
}

export function segments(s: Skeleton): Segment[] {
  const seg = (name: SegmentName, from: Vec, to: Vec, width: number, side: Segment['side'] = 0): Segment => ({ name, from, to, width, side });
  return [
    seg('torsoLower', s.pelvis, s.mid, 0.17),
    seg('torsoUpper', s.mid, s.chest, 0.21),
    seg('hips', s.hipL, s.hipR, 0.13),
    seg('shoulders', s.shoulderL, s.shoulderR, 0.1),
    seg('upperArmR', s.shoulderR, s.elbowR, 0.085, 1),
    seg('foreArmR', s.elbowR, s.handR, 0.065, 1),
    seg('upperArmL', s.shoulderL, s.elbowL, 0.085, -1),
    seg('foreArmL', s.elbowL, s.handL, 0.065, -1),
    seg('thighR', s.hipR, s.kneeR, 0.12, 1),
    seg('shinR', s.kneeR, s.footR, 0.085, 1),
    seg('thighL', s.hipL, s.kneeL, 0.12, -1),
    seg('shinL', s.kneeL, s.footL, 0.085, -1),
  ];
}

const MUSCLE_SEGMENTS: Record<Muscle, SegmentName[]> = {
  chest: ['torsoUpper'],
  back: ['torsoUpper'],
  shoulders: ['shoulders'],
  triceps: ['upperArmR', 'upperArmL'],
  biceps: ['upperArmR', 'upperArmL'],
  abs: ['torsoLower'],
  obliques: ['torsoLower'],
  lowerback: ['torsoLower'],
  glutes: ['hips'],
  hipflexors: ['hips'],
  quads: ['thighR', 'thighL'],
  hamstrings: ['thighR', 'thighL'],
  calves: ['shinR', 'shinL'],
  cardio: [],
};

export function activeSegments(muscles: readonly Muscle[]): Set<SegmentName> {
  return new Set(muscles.flatMap((m) => MUSCLE_SEGMENTS[m]));
}
