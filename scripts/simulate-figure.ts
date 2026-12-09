/**
 * Checks the pure parts of the 3D exercise figure over every motion and frame: skeleton, bone frames,
 * facing, muscle placement, mesh data, joint angles, view presets and the camera fit.
 * Imports only anatomy.ts, engine.ts and poses.ts (no three.js, no DOM). Run: npm run simulate:figure
 */
import {
  AngleFilter,
  BONE_IDS,
  MUSCLE_PARTS,
  PART_BONES,
  angleKinds,
  boneMatrix,
  boneScale,
  buildBodyMeshes,
  buildMuscleMeshes,
  fitSphere,
  frontYaw,
  jointAngles,
  limbTransform,
  makeRig,
  partDepth,
  partShape,
  partWorldCentre,
  solveRig,
  supportPlanes,
  viewTargets,
  wrapPi,
  type Angles,
  type BoneId,
  type MeshData,
  type PartBone,
} from '../src/ui/figure/anatomy';
import { BONES, poseAt, skeleton, type Skeleton, type Vec } from '../src/ui/figure/engine';
import { MOTIONS, type Motion } from '../src/ui/figure/poses';

/* ---------- tiny test harness: counts failures per check and keeps the first details ---------- */

const results = new Map<string, { runs: number; fails: number; details: string[] }>();
function check(name: string, ok: boolean, detail = ''): void {
  let r = results.get(name);
  if (!r) {
    r = { runs: 0, fails: 0, details: [] };
    results.set(name, r);
  }
  r.runs++;
  if (!ok) {
    r.fails++;
    if (r.details.length < 3) r.details.push(detail);
  }
}
const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;
const finite = (v: ArrayLike<number>) => Array.from(v).every((x) => Number.isFinite(x));
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const len = (a: ArrayLike<number>) => Math.hypot(a[0]!, a[1]!, a[2]!);
const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): Vec => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];
const fmt = (v: ArrayLike<number>) => `[${Array.from(v).map((x) => x.toFixed(3)).join(', ')}]`;

const ids = Object.keys(MOTIONS) as (keyof typeof MOTIONS)[];
const rig = makeRig();
const angles: Angles = { elbow: 0, knee: 0, hip: 0, line: 0 };

interface Range {
  min: number;
  max: number;
}
const ranges = new Map<string, Record<keyof Angles, Range>>();

/* ---------- 1. every motion, many moments ---------- */

function sampleTimes(motion: Motion): number[] {
  const times: number[] = [];
  const n = motion.frames.length;
  for (let i = 0; i < n; i++) times.push((i / n) * motion.ms); // exactly the key poses
  for (let i = 0; i < 40; i++) times.push((i / 40) * motion.ms + 7);
  return times;
}

function checkFrame(id: string, motion: Motion, t: number): void {
  const pose = poseAt(motion, t);
  const s: Skeleton = skeleton(pose);
  const where = `${id} @${t.toFixed(0)}ms`;
  const joints = Object.values(s);
  check('skeleton has no NaN', joints.every((j) => finite(j)), where);

  // Bone lengths stay constant (the IK clamps the reach, never the bones).
  const lengths: [string, number, number][] = [
    ['upper arm R', dist(s.shoulderR, s.elbowR), BONES.upperArm],
    ['upper arm L', dist(s.shoulderL, s.elbowL), BONES.upperArm],
    ['forearm R', dist(s.elbowR, s.handR), BONES.forearm],
    ['forearm L', dist(s.elbowL, s.handL), BONES.forearm],
    ['thigh R', dist(s.hipR, s.kneeR), BONES.thigh],
    ['thigh L', dist(s.hipL, s.kneeL), BONES.thigh],
    ['shin R', dist(s.kneeR, s.footR), BONES.shin],
    ['shin L', dist(s.kneeL, s.footL), BONES.shin],
    ['shoulder width', dist(s.shoulderR, s.shoulderL), BONES.shoulderHalf * 2],
    ['hip width', dist(s.hipR, s.hipL), BONES.hipHalf * 2],
  ];
  for (const [name, got, want] of lengths) check(`bone length constant: ${name}`, near(got, want, 1e-6), `${where}: ${got} vs ${want}`);
  const spine = dist(s.pelvis, s.chest);
  check('spine length stays between 0.40 and 0.60', spine > 0.4 && spine < 0.6, `${where}: ${spine.toFixed(3)}`);

  solveRig(pose, s, planes, rig);
  // Frames: unit, orthogonal, right handed, finite.
  for (const bone of BONE_IDS) {
    const f = rig.bones[bone];
    const ok =
      finite(f.o) && finite(f.x) && finite(f.y) && finite(f.z) &&
      near(len(f.x), 1, 1e-6) && near(len(f.y), 1, 1e-6) && near(len(f.z), 1, 1e-6) &&
      near(dot(f.x, f.y), 0, 1e-6) && near(dot(f.y, f.z), 0, 1e-6) && near(dot(f.x, f.z), 0, 1e-6);
    check('bone frames are finite, unit and orthogonal', ok, `${where} ${bone}`);
    check('bone frames are right handed', dot(cross(f.x, f.y), f.z) > 0.999999, `${where} ${bone}`);
    const m: number[] = new Array(16).fill(0);
    boneMatrix(f, boneScale(bone, f), m);
    check('bone matrices are finite', finite(m), `${where} ${bone}`);
  }
  // Frames sit on the right joints and span them with the right length.
  const joint = (bone: BoneId, from: Vec, to: Vec, want?: number) => {
    const f = rig.bones[bone];
    const end: Vec = [f.o[0] + f.y[0] * f.len, f.o[1] + f.y[1] * f.len, f.o[2] + f.y[2] * f.len];
    check(`frame ${bone} starts at its joint`, dist(f.o, from) < 1e-9, where);
    check(`frame ${bone} ends at the next joint`, dist(end, to) < 1e-6, `${where}: ${fmt(end)} vs ${fmt(to)}`);
    if (want !== undefined) check(`frame ${bone} has the bone length`, near(f.len, want, 1e-6), where);
  };
  joint('lower', s.pelvis, s.mid);
  joint('upper', s.mid, s.chest);
  joint('neck', s.chest, s.head);
  joint('upperArmR', s.shoulderR, s.elbowR, BONES.upperArm);
  joint('upperArmL', s.shoulderL, s.elbowL, BONES.upperArm);
  joint('foreArmR', s.elbowR, s.handR, BONES.forearm);
  joint('foreArmL', s.elbowL, s.handL, BONES.forearm);
  joint('thighR', s.hipR, s.kneeR, BONES.thigh);
  joint('thighL', s.hipL, s.kneeL, BONES.thigh);
  joint('shinR', s.kneeR, s.footR, BONES.shin);
  joint('shinL', s.kneeL, s.footL, BONES.shin);
  check('head frame sits on the head', dist(rig.bones.head.o, s.head) < 1e-9, where);

  // Facing: unit vectors, consistent handedness (front = up x right), no wild twist.
  check('front vector is unit', near(len(rig.front), 1, 1e-6), where);
  check('front is square to the upper spine', near(dot(rig.front, rig.bones.upper.y), 0, 1e-6), where);
  const guide = cross(rig.bones.upper.y, rig.right);
  if (len(guide) > 0.15) check('front = spine x shoulder line', dot(rig.front, guide) > 0, where);
  const guideLow = cross(rig.bones.lower.y, [pose.hipSide?.[0] ?? 0, pose.hipSide?.[1] ?? 0, pose.hipSide?.[2] ?? 1]);
  if (len(guideLow) > 0.15) check('pelvis front = spine x hip line', dot(rig.bones.lower.z, guideLow) > 0, where);
  check('shoulders and hips are not twisted by more than 75 degrees', dot(rig.bones.lower.z, rig.bones.upper.z) > 0.25, `${where}: ${dot(rig.bones.lower.z, rig.bones.upper.z).toFixed(2)}`);
  check('heading is a horizontal unit vector', near(len(rig.heading), 1, 1e-6) && near(rig.heading[1], 0, 1e-9), where);
  check('face looks the way the chest faces', dot(rig.bones.head.z, rig.front) > 0.4, `${where}: ${dot(rig.bones.head.z, rig.front).toFixed(2)}`);
  check('neck is not flipped against the spine', dot(rig.bones.neck.y, rig.up) > 0.25, where);

  // Hands and feet do not sink through the floor (a few centimetres of soft tolerance).
  for (const side of ['R', 'L'] as const) {
    const h = rig.bones[`hand${side}` as BoneId];
    const palm = h.o[1] + h.y[1] * 0.17 - h.z[1] * 0.012;
    check('hands stay above the floor', palm > -0.02, `${where} ${side}: ${palm.toFixed(3)}`);
    const foot = rig.bones[`foot${side}` as BoneId];
    const sole = foot.o[1] + foot.y[1] * 0.19 - foot.z[1] * 0.058;
    check('toes stay above the floor', sole > -0.02, `${where} ${side}: ${sole.toFixed(3)}`);
    check('feet stay on the same side of the shin (no flipped foot)', dot(foot.y, rig.bones[`shin${side}` as BoneId].y) < 0.9, where);
  }

  // Joint angles.
  jointAngles(s, angles);
  check('angles are finite', finite([angles.elbow, angles.knee, angles.hip, angles.line]), where);
  check('angles are within 0..180', [angles.elbow, angles.knee, angles.hip, angles.line].every((a) => a >= 0 && a <= 180.0001), `${where}: ${JSON.stringify(angles)}`);
  const r = ranges.get(id) ?? {
    elbow: { min: 999, max: -999 },
    knee: { min: 999, max: -999 },
    hip: { min: 999, max: -999 },
    line: { min: 999, max: -999 },
  };
  for (const k of ['elbow', 'knee', 'hip', 'line'] as const) {
    r[k].min = Math.min(r[k].min, angles[k]);
    r[k].max = Math.max(r[k].max, angles[k]);
  }
  ranges.set(id, r);

  // Muscles sit on the correct side of their bone.
  for (const list of Object.values(MUSCLE_PARTS)) {
    for (const part of list) {
      if (part.c || part.az === undefined) continue;
      const cosA = Math.cos(part.az);
      if (Math.abs(cosA) < 0.3) continue;
      for (const bone of PART_BONES[part.bone]) {
        const f = rig.bones[bone];
        const sy = boneScale(bone, f);
        const centre = partWorldCentre(part, f, sy, [0, 0, 0]);
        const shape = partShape(part);
        const axis: Vec = [f.o[0] + f.y[0] * shape.c[1] * sy, f.o[1] + f.y[1] * shape.c[1] * sy, f.o[2] + f.y[2] * shape.c[1] * sy];
        const off: Vec = [centre[0] - axis[0], centre[1] - axis[1], centre[2] - axis[2]];
        const side = dot(off, f.z);
        check(`${part.muscle} part sits on the ${cosA > 0 ? 'front' : 'back'} of ${part.bone}`, cosA > 0 ? side > 0.005 : side < -0.005, `${where} ${bone}: ${side.toFixed(3)}`);
      }
    }
  }
}

const unreachable = new Map<string, number>();
const motionPlanes = new Map<string, ReturnType<typeof supportPlanes>>();
let planes = supportPlanes(MOTIONS.pushup_std);
for (const id of ids) {
  const motion = MOTIONS[id];
  planes = supportPlanes(motion);
  motionPlanes.set(id, planes);
  for (const t of sampleTimes(motion)) checkFrame(id, motion, t);
  // Authored targets that the arms or legs cannot reach (informational).
  for (let i = 0; i < motion.frames.length; i++) {
    const p = motion.frames[i]!;
    const s = skeleton(p);
    const miss = Math.max(dist(s.handR, p.h), dist(s.footR, p.f));
    if (miss > 0.02) unreachable.set(id, Math.max(unreachable.get(id) ?? 0, miss));
  }
}

/* ---------- 2. facing and muscle sides in named poses ---------- */

function rigAt(id: keyof typeof MOTIONS, frac: number): typeof rig {
  const motion = MOTIONS[id];
  const pose = poseAt(motion, motion.ms * frac);
  solveRig(pose, skeleton(pose), supportPlanes(motion), rig);
  return rig;
}

const facing: [keyof typeof MOTIONS, number, string, (r: typeof rig) => boolean][] = [
  ['pushup_std', 0, 'push-up top: chest faces the floor', (r) => r.front[1] < -0.6],
  ['pushup_std', 0.5, 'push-up bottom: chest faces the floor', (r) => r.front[1] < -0.9],
  ['pushup_std', 0, 'push-up: head end is heading +x', (r) => r.heading[0] > 0.95],
  ['pushup_diamond', 0, 'diamond push-up: chest faces the floor', (r) => r.front[1] < -0.6],
  ['pushup_incline', 0, 'incline push-up: chest faces down', (r) => r.front[1] < -0.5],
  ['pushup_decline', 0.5, 'decline push-up: chest faces down', (r) => r.front[1] < -0.7],
  ['pushup_wall', 0, 'wall push-up: faces the wall (+x)', (r) => r.front[0] > 0.5],
  ['plank', 0, 'plank: chest faces the floor', (r) => r.front[1] < -0.6],
  ['mountain', 0, 'mountain climber: chest faces the floor', (r) => r.front[1] < -0.6],
  ['superman', 0, 'superman: chest faces the floor', (r) => r.front[1] < -0.6],
  ['plank_side', 0, 'side plank: chest faces sideways (+z)', (r) => r.front[2] > 0.7],
  ['crunch', 0, 'crunch: chest faces the ceiling', (r) => r.front[1] > 0.7],
  ['glute_bridge', 0.5, 'glute bridge: chest faces the ceiling', (r) => r.front[1] > 0.7],
  ['legraise', 0, 'leg raise: chest faces the ceiling', (r) => r.front[1] > 0.7],
  ['deadbug', 0, 'dead bug: chest faces the ceiling', (r) => r.front[1] > 0.7],
  ['hollow_hold', 0, 'hollow hold: chest faces the ceiling', (r) => r.front[1] > 0.5],
  ['crunch', 0, 'supine: head end heading is -x', (r) => r.heading[0] < -0.9],
  ['squat', 0, 'standing: faces +x', (r) => r.front[0] > 0.9],
  ['squat', 0.5, 'squat: chest still faces forward', (r) => r.front[0] > 0.5],
  ['lunge', 0.5, 'lunge: faces +x', (r) => r.front[0] > 0.9],
  ['pullup', 0, 'pull-up: faces +x', (r) => r.front[0] > 0.9],
  ['mob_catcow', 0, 'cat-cow: chest faces the floor', (r) => r.front[1] < -0.4],
  ['mob_child', 0, 'child pose: faces down', (r) => r.front[1] < -0.3],
  ['mob_cobra', 0, 'cobra: chest faces down', (r) => r.front[1] < -0.3],
  ['run_easy', 0, 'running: faces +x', (r) => r.front[0] > 0.9],
  ['bike', 0, 'bike: faces +x', (r) => r.front[0] > 0.7],
  ['squat', 0, 'standing feet point forwards', (r) => r.bones.footR.y[0] > 0.9 && r.bones.footL.y[0] > 0.9],
  ['squat', 0, 'standing soles are flat on the floor', (r) => r.bones.footR.z[1] > 0.95],
  ['pushup_std', 0, 'push-up: toes point down and forward', (r) => r.bones.footR.y[1] < 0 && r.bones.footR.y[0] > 0],
  ['pushup_std', 0, 'push-up: palms are flat on the floor', (r) => r.bones.handR.z[1] > 0.95 && r.bones.handR.y[0] > 0.95],
  ['pushup_incline', 0, 'incline push-up: palms flat on the box', (r) => r.bones.handR.z[1] > 0.9],
  ['pushup_wall', 0, 'wall push-up: palms against the wall', (r) => r.bones.handR.z[0] < -0.9 && r.bones.handR.y[1] > 0.9],
  ['squat', 0, 'standing: elbow tip points back, biceps side forward', (r) => r.bones.upperArmR.z[0] > 0.8],
];
for (const [id, frac, name, test] of facing) {
  const r = rigAt(id, frac);
  check(`facing: ${name}`, test(r), `${id}@${frac}: front ${fmt(r.front)}, heading ${fmt(r.heading)}`);
}

// Push-up: the chest muscles hang below the spine, the back muscles ride on top (also at the bottom).
for (const frac of [0, 0.5]) {
  const r = rigAt('pushup_std', frac);
  for (const part of [...MUSCLE_PARTS.chest, ...MUSCLE_PARTS.back, ...MUSCLE_PARTS.abs, ...MUSCLE_PARTS.lowerback, ...MUSCLE_PARTS.glutes]) {
    const f = r.bones[PART_BONES[part.bone][0]!];
    const sy = boneScale(PART_BONES[part.bone][0]!, f);
    const c = partWorldCentre(part, f, sy, [0, 0, 0]);
    const shape = partShape(part);
    const axisY = f.o[1] + f.y[1] * shape.c[1] * sy;
    const front = Math.cos(part.az ?? 0) > 0;
    check(`push-up: ${part.muscle} is ${front ? 'below' : 'above'} the spine`, front ? c[1] < axisY - 0.01 : c[1] > axisY + 0.01, `${frac}: ${(c[1] - axisY).toFixed(3)}`);
  }
}
// Supine: the abs face the ceiling.
{
  const r = rigAt('crunch', 0);
  for (const part of MUSCLE_PARTS.abs) {
    const f = r.bones.lower;
    const c = partWorldCentre(part, f, boneScale('lower', f), [0, 0, 0]);
    const axisY = f.o[1] + f.y[1] * partShape(part).c[1];
    check('supine: abs face up', c[1] > axisY + 0.005, (c[1] - axisY).toFixed(3));
  }
}

/* ---------- 3. mesh data ---------- */

function checkMesh(name: string, m: MeshData, maxExtent: number): void {
  const n = m.positions.length / 3;
  check(`mesh ${name}: no NaN`, finite(m.positions) && finite(m.normals) && finite(m.colors), name);
  check(`mesh ${name}: sizes agree`, m.normals.length === m.positions.length && m.colors.length === m.positions.length && m.indices.length % 3 === 0, name);
  check(`mesh ${name}: indices in range`, m.indices.every((i) => i < n), name);
  check(`mesh ${name}: fits in 16 bit indices`, n < 65535, `${n}`);
  let badNormal = 0;
  for (let i = 0; i < n; i++) if (!near(Math.hypot(m.normals[i * 3]!, m.normals[i * 3 + 1]!, m.normals[i * 3 + 2]!), 1, 1e-3)) badNormal++;
  check(`mesh ${name}: normals are unit`, badNormal === 0, `${badNormal} of ${n}`);
  let wrong = 0;
  let tris = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = m.indices[t]!;
    const b = m.indices[t + 1]!;
    const c = m.indices[t + 2]!;
    const p = (i: number): Vec => [m.positions[i * 3]!, m.positions[i * 3 + 1]!, m.positions[i * 3 + 2]!];
    const pa = p(a);
    const e1: Vec = [p(b)[0] - pa[0], p(b)[1] - pa[1], p(b)[2] - pa[2]];
    const e2: Vec = [p(c)[0] - pa[0], p(c)[1] - pa[1], p(c)[2] - pa[2]];
    const g = cross(e1, e2);
    if (len(g) < 1e-10) continue;
    tris++;
    const avg: Vec = [0, 0, 0];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) avg[k] = avg[k]! + m.normals[i * 3 + k]!;
    if (dot(g, avg) <= 0) wrong++;
  }
  check(`mesh ${name}: triangles wind outwards`, wrong <= tris * 0.01, `${wrong} of ${tris} face the wrong way`);
  let extent = 0;
  for (let i = 0; i < n; i++) extent = Math.max(extent, Math.hypot(m.positions[i * 3]!, m.positions[i * 3 + 1]! - 0.2, m.positions[i * 3 + 2]!));
  check(`mesh ${name}: stays within ${maxExtent} m of its bone`, extent <= maxExtent, extent.toFixed(3));
}
const body = buildBodyMeshes();
for (const [name, mesh] of Object.entries(body)) checkMesh(name, mesh, 0.55);
for (const m of buildMuscleMeshes()) checkMesh(`muscle ${m.muscle}/${m.bone}`, m.data, 0.6);

// Every muscle of the app has a shape (cardio is shown by the whole body glowing).
for (const [muscle, parts] of Object.entries(MUSCLE_PARTS)) {
  check(`muscle ${muscle} has shapes`, muscle === 'cardio' || parts.length > 0, muscle);
  for (const part of parts) {
    const shape = partShape(part);
    check('muscle shapes are finite and positive', finite(shape.c) && finite(shape.rot) && shape.r.every((x) => x > 0), muscle);
    if (!part.c) {
      const depth = partDepth(part);
      check('muscle centres lie inside the body surface but not deep', depth < 0 && depth > -0.85, `${muscle}/${part.bone}: ${depth.toFixed(2)}`);
      check('muscle bulge is a few millimetres', (part.bulge ?? 0.008) > 0 && (part.bulge ?? 0.008) < 0.02, muscle);
    }
  }
}
const partBones = new Set<PartBone>(Object.values(MUSCLE_PARTS).flatMap((l) => l.map((p) => p.bone)));
check('every muscle bone kind exists in the rig', [...partBones].every((b) => PART_BONES[b].every((id) => BONE_IDS.includes(id))), '');

/* ---------- 4. limb transform from two points ---------- */

let seed = 12345;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296) * 2 - 1;
for (let i = 0; i < 400; i++) {
  const a: Vec = [rand(), rand(), rand()];
  const b: Vec = [rand(), rand(), rand()];
  const radius = 0.01 + Math.abs(rand()) * 0.1;
  const m: number[] = new Array(16).fill(0);
  limbTransform(a, b, radius, m);
  const apply = (x: number, y: number, z: number): Vec => [m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!];
  check('limb transform: start lands on a', dist(apply(0, 0, 0), a) < 1e-9, '');
  check('limb transform: end lands on b', dist(apply(0, 1, 0), b) < 1e-9, '');
  const px = apply(1, 0, 0);
  const pz = apply(0, 0, 1);
  check('limb transform: radius and square cross section', near(dist(px, a), radius, 1e-9) && near(dist(pz, a), radius, 1e-9), '');
  const ax: Vec = [px[0] - a[0], px[1] - a[1], px[2] - a[2]];
  const ay: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const az: Vec = [pz[0] - a[0], pz[1] - a[1], pz[2] - a[2]];
  check('limb transform: axes are orthogonal and right handed', near(dot(ax, ay), 0, 1e-9) && near(dot(ay, az), 0, 1e-9) && dot(cross(ax, ay), az) > 0, '');
  check('limb transform: finite', finite(m), '');
}
{
  const m: number[] = new Array(16).fill(0);
  limbTransform([0, 0, 0], [0, 0, 0], 0.1, m);
  check('limb transform survives two equal points', finite(m), '');
  limbTransform([0, 0, 0], [0, 1, 0], 0.1, m);
  check('limb transform survives a vertical segment', finite(m) && near(m[5]!, 1, 1e-9), '');
  limbTransform([1, 2, 3], [1, 2, 3 + 1e-12], 0.1, m);
  check('limb transform survives a tiny segment', finite(m), '');
}

/* ---------- 5. angle filter: steady, no flicker, steps of 5 ---------- */

{
  const f = new AngleFilter();
  let changes = 0;
  let last = NaN;
  for (let i = 0; i < 1200; i++) {
    const noisy = 92.5 + 1.3 * Math.sin(i * 0.9) + 0.6 * Math.sin(i * 2.3);
    const shown = f.update(noisy, 16);
    if (i > 40 && shown !== last) changes++;
    last = shown;
  }
  check('angle filter does not flicker on a rounding boundary', changes === 0, `${changes} changes`);
  const g = new AngleFilter();
  const seen: number[] = [];
  for (let i = 0; i <= 150; i++) {
    const shown = g.update(180 - (i / 150) * 90, 16);
    if (seen[seen.length - 1] !== shown) seen.push(shown);
  }
  check('angle filter shows multiples of five', seen.every((v) => v % 5 === 0), seen.join(','));
  check('angle filter follows a steady movement downwards', seen.every((v, i) => i === 0 || v < seen[i - 1]!), seen.join(','));
  check('angle filter arrives close to the end value', Math.abs(seen[seen.length - 1]! - 90) <= 10, seen.join(','));
  check('angle filter shows the first value at once', new AngleFilter().update(87.2, 16) === 85, '');
}
check('angleKinds: push gives the elbow', angleKinds(['chest', 'triceps']).join() === 'elbow', '');
check('angleKinds: legs give knee and hip', angleKinds(['quads', 'glutes']).join() === 'knee,hip', '');
check('angleKinds: core gives the body line', angleKinds(['abs']).join() === 'line', '');
check('angleKinds: cardio alone gives nothing', angleKinds(['cardio']).length === 0, '');

/* ---------- 6. views and camera fit ---------- */

for (const id of ids) {
  const motion = MOTIONS[id];
  const v = viewTargets(motion);
  check('view presets are finite', Object.values(v).every((t) => Number.isFinite(t.yaw) && Number.isFinite(t.pitch)), id);
  check('default view keeps the yaw of the motion', near(v.free.yaw, ((motion.yaw ?? 20) * Math.PI) / 180, 1e-12), id);
  check('side view is a pure side view', v.side.yaw === 0, id);
  check('top view looks down steeply', v.top.pitch > 1.2, id);
  check('top view is turned half a turn from the front view', near(Math.abs(wrapPi(v.top.yaw - v.front.yaw)), Math.PI, 1e-9), id);
  const sphere = fitSphere(motion);
  check('fit sphere is finite and of a sensible size', finite(sphere.c) && sphere.r > 0.5 && sphere.r < 2.2, `${id}: ${sphere.r.toFixed(2)}`);
  let outside = 0;
  for (let i = 0; i < 90; i++) {
    const s = skeleton(poseAt(motion, (i / 90) * motion.ms));
    for (const j of Object.values(s)) if (dist(j, sphere.c) > sphere.r) outside++;
  }
  check('fit sphere holds every joint of the whole motion', outside === 0, `${id}: ${outside} joints outside`);
}
check('front view of a push-up looks along -x from +x', near(frontYaw(MOTIONS.pushup_std), Math.PI / 2, 1e-6), String(frontYaw(MOTIONS.pushup_std)));
check('front view of a standing figure comes from +x', near(frontYaw(MOTIONS.squat), Math.PI / 2, 0.2), String(frontYaw(MOTIONS.squat)));
check('front view when lying on the back comes from the head end (-x)', near(frontYaw(MOTIONS.crunch), -Math.PI / 2, 0.2), String(frontYaw(MOTIONS.crunch)));
check('wrapPi wraps', near(wrapPi(3 * Math.PI), Math.PI, 1e-9) || near(wrapPi(3 * Math.PI), -Math.PI, 1e-9), '');

/* ---------- report ---------- */

let failed = 0;
for (const [name, r] of results) {
  const ok = r.fails === 0;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? `  (${r.runs})` : `  (${r.fails} of ${r.runs})`}`);
  if (!ok) for (const d of r.details) console.log(`       ${d}`);
}

console.log('\nJoint angle ranges over every motion (degrees, 180 = straight):');
const worst: Record<keyof Angles, { id: string; v: number }> = { elbow: { id: '', v: 999 }, knee: { id: '', v: 999 }, hip: { id: '', v: 999 }, line: { id: '', v: 999 } };
for (const [id, r] of ranges) {
  for (const k of ['elbow', 'knee', 'hip', 'line'] as const) if (r[k].min < worst[k].v) worst[k] = { id, v: r[k].min };
}
for (const k of ['elbow', 'knee', 'hip', 'line'] as const) console.log(`  smallest ${k}: ${worst[k].v.toFixed(0)} in ${worst[k].id}`);
const folded: string[] = [];
for (const [id, r] of ranges) {
  if (r.elbow.min < 25) folded.push(`${id}: elbow ${r.elbow.min.toFixed(0)}`);
  if (r.knee.min < 25) folded.push(`${id}: knee ${r.knee.min.toFixed(0)}`);
}
if (folded.length) console.log(`  note: very folded joints on the way between two key poses (the hand or foot path runs close to its own shoulder or hip): ${folded.join('; ')}`);
check('elbow never folds shut (> 5 degrees)', worst.elbow.v > 5, `${worst.elbow.id}: ${worst.elbow.v.toFixed(0)}`);
check('knee never folds shut (> 20 degrees)', worst.knee.v > 20, `${worst.knee.id}: ${worst.knee.v.toFixed(0)}`);
check('hip never folds shut (> 10 degrees)', worst.hip.v > 10, `${worst.hip.id}: ${worst.hip.v.toFixed(0)}`);
check('body line stays open (> 60 degrees)', worst.line.v > 60, `${worst.line.id}: ${worst.line.v.toFixed(0)}`);
for (const name of ['elbow never folds shut (> 5 degrees)', 'knee never folds shut (> 20 degrees)', 'hip never folds shut (> 10 degrees)', 'body line stays open (> 60 degrees)']) {
  const r = results.get(name)!;
  if (r.fails) {
    failed++;
    console.log(`FAIL ${name}  ${r.details.join('; ')}`);
  }
}

if (unreachable.size) {
  console.log('\nNote: authored hand/foot targets out of reach in these motions (the arm or leg stretches to its limit instead):');
  for (const [id, miss] of unreachable) console.log(`  ${id}: ${(miss * 100).toFixed(0)} cm`);
}
console.log(`\n${results.size} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
