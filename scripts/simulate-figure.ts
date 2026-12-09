/**
 * Checks the pure parts of the 3D exercise figure over every motion and frame: skeleton, bone frames,
 * facing, the skinned body file (public/figure/body.bin, retargeted onto the skeleton), muscle masks,
 * joint angles, view presets and the camera fit.
 * Imports only anatomy.ts, body.ts, engine.ts and poses.ts (no three.js, no DOM). Run: npm run simulate:figure
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  AngleFilter,
  BONE_IDS,
  angleKinds,
  boneMatrix,
  fitPoints,
  fitSphere,
  frontYaw,
  jointAngles,
  limbTransform,
  makeRig,
  solveRig,
  supportPlanes,
  viewTargets,
  wrapPi,
  type Angles,
  type BoneId,
} from '../src/ui/figure/anatomy';
import { boneScale, glowField, parseBody, restInverse, type BodyAsset } from '../src/ui/figure/body';
import { MUSCLES, type Muscle } from '../src/domain/exercises';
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

const bodyFile = readFileSync(resolve(process.cwd(), 'public/figure/body.bin'));
const body: BodyAsset = parseBody(bodyFile.buffer.slice(bodyFile.byteOffset, bodyFile.byteOffset + bodyFile.byteLength) as ArrayBuffer);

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
    const rest = body.bones.find((b) => b.id === bone)!;
    const sy = boneScale(rest, f);
    boneMatrix(f, sy, m);
    check('bone matrices are finite', finite(m), `${where} ${bone}`);
    check('bones are stretched by less than 35 per cent', sy > 0.74 && sy < 1.35, `${where} ${bone}: ${sy.toFixed(2)}`);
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

/* ---------- 3. the body file: integrity, muscle masks, and the body posed on every motion ---------- */

{
  const n = body.vertices;
  check('body: 16 bones in the order of the rig', body.bones.map((b) => b.id).join() === BONE_IDS.join(), body.bones.map((b) => b.id).join());
  check('body: positions are finite', finite(body.position), '');
  check('body: indices are in range and fit 16 bits', body.index.length === body.triangles * 3 && body.index.every((i) => i < n) && n < 65535, `${n} vertices`);
  let lo = Infinity;
  let hi = -Infinity;
  for (let v = 0; v < n; v++) {
    lo = Math.min(lo, body.position[v * 3 + 1]!);
    hi = Math.max(hi, body.position[v * 3 + 1]!);
  }
  check('body: stands on the floor', Math.abs(lo) < 0.02, `lowest ${lo.toFixed(3)}`);
  check('body: is about as tall as the skeleton (1.65 to 1.85 m)', hi > 1.65 && hi < 1.85, `top ${hi.toFixed(3)}`);
  let badWeights = 0;
  let badIndex = 0;
  for (let v = 0; v < n; v++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      sum += body.skinWeight[v * 4 + k]!;
      if (body.skinIndex[v * 4 + k]! >= BONE_IDS.length) badIndex++;
    }
    if (sum !== 255) badWeights++;
  }
  check('body: skin weights add up to 1', badWeights === 0, `${badWeights} vertices`);
  check('body: skin indices name existing bones', badIndex === 0, `${badIndex}`);
  check('body: cloth distances are finite', finite(body.cloth), '');
  // Share of the surface (by triangle area, not by vertex count: hands and face are dense) that is cloth.
  let area = 0;
  let shorts = 0;
  let shoes = 0;
  for (let t = 0; t < body.triangles; t++) {
    const a = body.index[t * 3]!;
    const b = body.index[t * 3 + 1]!;
    const d = body.index[t * 3 + 2]!;
    const ux = body.position[b * 3]! - body.position[a * 3]!;
    const uy = body.position[b * 3 + 1]! - body.position[a * 3 + 1]!;
    const uz = body.position[b * 3 + 2]! - body.position[a * 3 + 2]!;
    const vx = body.position[d * 3]! - body.position[a * 3]!;
    const vy = body.position[d * 3 + 1]! - body.position[a * 3 + 1]!;
    const vz = body.position[d * 3 + 2]! - body.position[a * 3 + 2]!;
    const tri = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    area += tri;
    if (body.cloth[a * 2]! + body.cloth[b * 2]! + body.cloth[d * 2]! < 0) shorts += tri;
    if (body.cloth[a * 2 + 1]! + body.cloth[b * 2 + 1]! + body.cloth[d * 2 + 1]! < 0) shoes += tri;
  }
  check('body: shorts cover a sensible part of the surface (8 to 25 per cent)', shorts > area * 0.08 && shorts < area * 0.25, `${((shorts / area) * 100).toFixed(1)}%`);
  check('body: shoes cover a small part of the surface (1.5 to 10 per cent)', shoes > area * 0.015 && shoes < area * 0.1, `${((shoes / area) * 100).toFixed(1)}%`);
  // No skin shows between the shorts and the crotch: every vertex between the legs below the waist is covered.
  let exposed = 0;
  for (let v = 0; v < n; v++) {
    const x = body.position[v * 3]!;
    const y = body.position[v * 3 + 1]!;
    const z = body.position[v * 3 + 2]!;
    if (Math.abs(x) < 0.09 && y > 0.78 && y < 0.9 && z > -0.14 && z < 0.14 && body.cloth[v * 2]! > 0) exposed++;
  }
  check('body: the groin is covered by the shorts', exposed === 0, `${exposed} vertices`);

  // Muscle masks: every muscle of the app has one, on the right region of the rest pose.
  const centre = (muscle: Muscle) => {
    const mask = body.masks[muscle];
    let w = 0;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let ax = 0;
    let left = 0;
    let right = 0;
    for (let i = 0; mask && i < mask.index.length; i++) {
      const v = mask.index[i]!;
      const g = mask.value[i]! / 255;
      const x = body.position[v * 3]!;
      w += g;
      sx += g * x;
      sy += g * body.position[v * 3 + 1]!;
      sz += g * body.position[v * 3 + 2]!;
      ax += g * Math.abs(x);
      if (x >= 0) left += g;
      else right += g;
    }
    return { w, x: sx / (w || 1), y: sy / (w || 1), z: sz / (w || 1), ax: ax / (w || 1), balance: left / (right || 1), count: mask?.index.length ?? 0 };
  };
  const c = Object.fromEntries(MUSCLES.filter((m) => m !== 'cardio').map((m) => [m, centre(m)])) as Record<Exclude<Muscle, 'cardio'>, ReturnType<typeof centre>>;
  for (const [m, info] of Object.entries(c)) {
    check(`mask ${m}: exists and is neither tiny nor huge`, info.count > 120 && info.count < 2400, `${info.count} vertices`);
    check(`mask ${m}: left and right are balanced`, info.balance > 0.7 && info.balance < 1.4, info.balance.toFixed(2));
    check(`mask ${m}: indices in range`, body.masks[m as Muscle]!.index.every((i) => i < n), '');
  }
  check('masks: chest above abs above hip flexors', c.chest.y > c.abs.y && c.abs.y > c.hipflexors.y, `${c.chest.y.toFixed(2)} ${c.abs.y.toFixed(2)} ${c.hipflexors.y.toFixed(2)}`);
  check('masks: shoulders higher than chest', c.shoulders.y > c.chest.y - 0.02, `${c.shoulders.y.toFixed(2)} vs ${c.chest.y.toFixed(2)}`);
  check('masks: chest in front of upper back', c.chest.z > c.back.z + 0.08, `${c.chest.z.toFixed(2)} vs ${c.back.z.toFixed(2)}`);
  check('masks: abs in front of lower back', c.abs.z > c.lowerback.z + 0.08, `${c.abs.z.toFixed(2)} vs ${c.lowerback.z.toFixed(2)}`);
  check('masks: biceps in front of triceps', c.biceps.z > c.triceps.z + 0.03, `${c.biceps.z.toFixed(2)} vs ${c.triceps.z.toFixed(2)}`);
  check('masks: quads in front of hamstrings', c.quads.z > c.hamstrings.z + 0.06, `${c.quads.z.toFixed(2)} vs ${c.hamstrings.z.toFixed(2)}`);
  check('masks: glutes behind the hip flexors', c.glutes.z < c.hipflexors.z - 0.08, `${c.glutes.z.toFixed(2)} vs ${c.hipflexors.z.toFixed(2)}`);
  check('masks: calves lower than hamstrings lower than glutes', c.calves.y < c.hamstrings.y && c.hamstrings.y < c.glutes.y, `${c.calves.y.toFixed(2)} ${c.hamstrings.y.toFixed(2)} ${c.glutes.y.toFixed(2)}`);
  check('masks: obliques sit further out than the abs', c.obliques.ax > c.abs.ax + 0.03, `${c.obliques.ax.toFixed(2)} vs ${c.abs.ax.toFixed(2)}`);
  check('masks: upper arm muscles are outside the torso', c.biceps.ax > 0.2 && c.triceps.ax > 0.2, `${c.biceps.ax.toFixed(2)}`);
  // The glow field of an exercise: soft, inside 0..1, and empty for no muscles.
  const glow = glowField(body, ['chest', 'triceps']);
  let glowMax = 0;
  let glowOn = 0;
  for (const g of glow) {
    glowMax = Math.max(glowMax, g);
    if (g > 0.05) glowOn++;
  }
  check('glow field: values from 0 to 1, a patch of the body', glowMax <= 1 && glowMax > 0.8 && glowOn > 150 && glowOn < n * 0.2, `${glowOn} vertices, max ${glowMax}`);
  check('glow field: empty without muscles', glowField(body, []).every((g) => g === 0), '');
  check('glow field: cardio alone has no patch (the whole body glows in the shader)', glowField(body, ['cardio']).every((g) => g === 0), '');

  // The body posed on the skeleton, CPU skinning like the shader does it.
  const rest = new Array<number>(16).fill(0);
  const posed = new Float32Array(n * 3);
  const kmat = new Float64Array(BONE_IDS.length * 12);
  const pm = new Array<number>(16).fill(0);
  const skinPose = (r: typeof rig) => {
    for (let bi = 0; bi < BONE_IDS.length; bi++) {
      const b = body.bones[bi]!;
      boneMatrix(r.bones[b.id], boneScale(b, r.bones[b.id]), pm);
      restInverse(b, rest);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
        let acc = 0;
        for (let k = 0; k < 4; k++) acc += pm[k * 4 + i]! * rest[k * 4 + j]!;
        kmat[bi * 12 + i * 4 + j] = acc;
      }
    }
    for (let v = 0; v < n; v++) {
      const x = body.position[v * 3]!;
      const y = body.position[v * 3 + 1]!;
      const z = body.position[v * 3 + 2]!;
      let px = 0;
      let py = 0;
      let pz = 0;
      for (let k = 0; k < 4; k++) {
        const w = body.skinWeight[v * 4 + k]! / 255;
        if (!w) continue;
        const o = body.skinIndex[v * 4 + k]! * 12;
        px += w * (kmat[o]! * x + kmat[o + 1]! * y + kmat[o + 2]! * z + kmat[o + 3]!);
        py += w * (kmat[o + 4]! * x + kmat[o + 5]! * y + kmat[o + 6]! * z + kmat[o + 7]!);
        pz += w * (kmat[o + 8]! * x + kmat[o + 9]! * y + kmat[o + 10]! * z + kmat[o + 11]!);
      }
      posed[v * 3] = px;
      posed[v * 3 + 1] = py;
      posed[v * 3 + 2] = pz;
    }
  };
  // Edges of the mesh (each once), to find places where the skin tears or folds over itself.
  const edgeSet = new Set<number>();
  for (let t = 0; t < body.triangles; t++) {
    const a = body.index[t * 3]!;
    const b = body.index[t * 3 + 1]!;
    const d = body.index[t * 3 + 2]!;
    for (const [u, w] of [[a, b], [b, d], [d, a]] as const) edgeSet.add(Math.min(u, w) * 65536 + Math.max(u, w));
  }
  const edges = [...edgeSet];
  const restLen = new Float32Array(edges.length);
  edges.forEach((e, i) => {
    const u = Math.floor(e / 65536);
    const w = e % 65536;
    restLen[i] = Math.hypot(body.position[u * 3]! - body.position[w * 3]!, body.position[u * 3 + 1]! - body.position[w * 3 + 1]!, body.position[u * 3 + 2]! - body.position[w * 3 + 2]!);
  });
  const stretch = { worst: 0, where: '' };
  let longest = { len: 0, where: '' };
  let floor = { lowest: Infinity, where: "" };
  const sunk = new Map<string, [number, number]>();
  for (const id of ids) {
    const motion = MOTIONS[id];
    const pl = supportPlanes(motion);
    const times = motion.frames.map((_, i) => (i / motion.frames.length) * motion.ms);
    for (let i = 0; i < 5; i++) times.push(((i + 0.5) / 5) * motion.ms);
    for (const t of times) {
      const pose = poseAt(motion, t);
      solveRig(pose, skeleton(pose), pl, rig);
      skinPose(rig);
      const where = `${id} @${t.toFixed(0)}ms`;
      check('posed body has no NaN', finite(posed), where);
      let low = Infinity;
      for (let v = 0; v < n; v++) low = Math.min(low, posed[v * 3 + 1]!);
      if (low < floor.lowest) floor = { lowest: low, where };
      if (low < (sunk.get(id)?.[0] ?? 0)) sunk.set(id, [low, t]);
      // Skinning blends can pull a short edge a long way at the crotch seam; what must never happen is a torn skin.
      let worst = 0;
      let longestHere = 0; // longest edge that was stretched to more than twice its length
      for (let i = 0; i < edges.length; i++) {
        const u = Math.floor(edges[i]! / 65536);
        const w = edges[i]! % 65536;
        const d = Math.hypot(posed[u * 3]! - posed[w * 3]!, posed[u * 3 + 1]! - posed[w * 3 + 1]!, posed[u * 3 + 2]! - posed[w * 3 + 2]!);
        worst = Math.max(worst, d / Math.max(restLen[i]!, 0.004));
        if (d > 2 * restLen[i]!) longestHere = Math.max(longestHere, d);
      }
      if (worst > stretch.worst) stretch.worst = worst;
      if (longestHere > longest.len) longest = { len: longestHere, where };
      check('posed body: no stretched edge of the skin is longer than 9 cm', longestHere < 0.09, `${where}: ${(longestHere * 100).toFixed(1)} cm`);
    }
  }
  // Knees may dip a little while a leg swings through the floor between two key poses (mountain climbers, burpee).
  check('posed body: nothing sinks more than 6.5 cm below the floor', floor.lowest > -0.065, `${floor.where}: ${floor.lowest.toFixed(3)}`);
  const deep = [...sunk].filter(([, v]) => v[0] < -0.02).sort((a, b) => a[1][0] - b[1][0]);
  if (deep.length) console.log(`Motions where something dips more than 2 cm below the floor: ${deep.map(([k, v]) => `${k} ${(v[0] * 100).toFixed(1)} cm @${v[1].toFixed(0)}ms`).join(', ')}`);
  console.log(`Posed body: lowest point ${floor.lowest.toFixed(3)} m (${floor.where}), longest stretched skin edge ${(longest.len * 100).toFixed(1)} cm (${longest.where}), most stretched edge x${stretch.worst.toFixed(1)}`);
  // Standing, the soles touch the floor.
  {
    const pose = poseAt(MOTIONS.squat, 0);
    solveRig(pose, skeleton(pose), supportPlanes(MOTIONS.squat), rig);
    skinPose(rig);
    let low = Infinity;
    for (let v = 0; v < n; v++) low = Math.min(low, posed[v * 3 + 1]!);
    check('standing: the soles are on the floor (within 1.5 cm)', Math.abs(low) < 0.015, low.toFixed(3));
  }
}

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
for (const id of ids) {
  const pts = fitPoints(MOTIONS[id]);
  check('fit points: finite, with a positive radius', finite(pts) && pts.length % 4 === 0 && pts.length >= 64, id);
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
