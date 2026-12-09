#!/usr/bin/env node
/**
 * Builds public/figure/body.bin, the skinned body of the 3D exercise figure, from the MakeHuman base
 * assets (CC0 1.0, see https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md).
 *
 * Input (not in git): .assets-src/ with base.obj, rigs/default.mhskel, rigs/default_weights.mhw and
 * targets/**.target. `node scripts/build-body.mjs --fetch` downloads them with the GitHub CLI.
 * Output: one binary with a small JSON header. Plain Node, no dependencies.
 *
 * What it does: applies a few morph targets (adult, athletic, slightly muscular man), drops the
 * helper geometry, collapses the 163 MakeHuman bones onto the 16 bones of the app's own skeleton
 * (src/ui/figure/anatomy.ts BONE_IDS), computes the rest frames of those bones, per-vertex masks of
 * the muscles the app can highlight, a cavity term that makes the muscle form read, and the signed
 * distances that the shader uses to draw shorts and shoes on the body (no nude look).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, '.assets-src');
const OUT = join(ROOT, 'public', 'figure', 'body.bin');

/* ---------- inputs: which MakeHuman files, and how strongly they are applied ---------- */

const MORPHS = [
  // Adult man, the three ethnic bases blended evenly (ethnic neutral), athletic and lean.
  ['macrodetails/african-male-young', 1 / 3],
  ['macrodetails/asian-male-young', 1 / 3],
  ['macrodetails/caucasian-male-young', 1 / 3],
  ['macrodetails/universal-male-young-maxmuscle-averageweight', 0.42],
  ['macrodetails/universal-male-young-maxmuscle-minweight', 0.16],
  ['macrodetails/universal-male-young-averagemuscle-minweight', 0.12],
  ['torso/torso-vshape-incr', 0.55],
  ['torso/torso-muscle-pectoral-incr', 0.6],
  ['torso/torso-muscle-dorsi-incr', 0.5],
  ['stomach/stomach-tone-incr', 0.6],
  ['buttocks/buttocks-volume-decr', 0.25],
  ...['l', 'r'].flatMap((s) => [
    [`armslegs/${s}-upperarm-muscle-incr`, 0.5],
    [`armslegs/${s}-upperarm-shoulder-muscle-incr`, 0.6],
    [`armslegs/${s}-lowerarm-muscle-incr`, 0.35],
    [`armslegs/${s}-upperleg-muscle-incr`, 0.5],
    [`armslegs/${s}-lowerleg-muscle-incr`, 0.6],
  ]),
];

const BASE = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data';
const FILES = ['3dobjs/base.obj', 'rigs/default.mhskel', 'rigs/default_weights.mhw', ...MORPHS.map(([f]) => `targets/${f}.target`)];

if (process.argv.includes('--fetch')) {
  for (const f of FILES) {
    const local = join(SRC, f === '3dobjs/base.obj' ? 'base.obj' : f);
    if (existsSync(local)) continue;
    mkdirSync(dirname(local), { recursive: true });
    const data = execFileSync('gh', ['api', '-H', 'Accept: application/vnd.github.raw', `repos/makehumancommunity/makehuman/contents/makehuman/data/${f}`], { maxBuffer: 1 << 28 });
    writeFileSync(local, data);
    console.log('fetched', f, `(${BASE}/${f})`);
  }
}

/* ---------- small vector helpers (plain arrays) ---------- */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a, fb = [0, 1, 0]) => {
  const l = len(a);
  return l > 1e-9 ? mul(a, 1 / l) : fb;
};
const perpTo = (v, onto) => sub(v, mul(onto, dot(v, onto)));
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const dist = (a, b) => len(sub(a, b));

/* ---------- 1. read the base mesh ---------- */

const objText = readFileSync(join(SRC, 'base.obj'), 'utf8').split('\n');
const allPos = []; // MakeHuman units: decimetres, y up, z forward, x towards the character's left
const bodyQuads = [];
{
  let group = '';
  for (const line of objText) {
    if (line.startsWith('v ')) {
      const t = line.split(' ');
      allPos.push([+t[1], +t[2], +t[3]]);
    } else if (line.startsWith('g ')) group = line.slice(2).trim();
    else if (group === 'body' && line.startsWith('f ')) bodyQuads.push(line.trim().split(/\s+/).slice(1).map((t) => parseInt(t, 10) - 1));
  }
}
console.log(`base mesh: ${allPos.length} vertices (with helpers), ${bodyQuads.length} body faces`);

/* ---------- 2. morph ---------- */

for (const [file, weight] of MORPHS) {
  const text = readFileSync(join(SRC, 'targets', `${file}.target`), 'utf8');
  let n = 0;
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const t = line.trim().split(/\s+/);
    if (t.length < 4) continue;
    const p = allPos[+t[0]];
    p[0] += +t[1] * weight;
    p[1] += +t[2] * weight;
    p[2] += +t[3] * weight;
    n++;
  }
  console.log(`  morph ${file} x${weight.toFixed(2)} (${n} vertices)`);
}

// Metres, soles on y = 0, centred left to right.
let yMin = Infinity;
for (const q of bodyQuads) for (const i of q) yMin = Math.min(yMin, allPos[i][1]);
const pos = allPos.map((p) => [p[0] * 0.1, (p[1] - yMin) * 0.1, p[2] * 0.1]);

/* ---------- 3. compact the body, triangulate ---------- */

const remap = new Map();
const orig = []; // new index -> original index
for (const q of bodyQuads)
  for (const i of q)
    if (!remap.has(i)) {
      remap.set(i, orig.length);
      orig.push(i);
    }
const N = orig.length;
const P = orig.map((i) => pos[i].slice());
const tris = [];
for (const q of bodyQuads) {
  const [a, b, c, d] = q.map((i) => remap.get(i));
  if (q.length === 3) {
    tris.push(a, b, c);
    continue;
  }
  // Split along the shorter diagonal.
  if (dist(P[a], P[c]) <= dist(P[b], P[d])) tris.push(a, b, c, a, c, d);
  else tris.push(a, b, d, b, c, d);
}
const T = tris.length / 3;
console.log(`body: ${N} vertices, ${T} triangles`);

// Neighbours (CSR).
const nbrSets = Array.from({ length: N }, () => new Set());
for (let t = 0; t < T; t++) {
  const [a, b, c] = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]];
  nbrSets[a].add(b).add(c);
  nbrSets[b].add(a).add(c);
  nbrSets[c].add(a).add(b);
}
const nbr = nbrSets.map((s) => [...s]);

function computeNormals(points) {
  const nrm = Array.from({ length: N }, () => [0, 0, 0]);
  for (let t = 0; t < T; t++) {
    const a = tris[t * 3];
    const b = tris[t * 3 + 1];
    const c = tris[t * 3 + 2];
    const f = cross(sub(points[b], points[a]), sub(points[c], points[a]));
    for (const v of [a, b, c]) {
      nrm[v][0] += f[0];
      nrm[v][1] += f[1];
      nrm[v][2] += f[2];
    }
  }
  return nrm.map((n) => norm(n));
}
let normals = computeNormals(P);
// Outward check: the chest must face +z. (MakeHuman winds its quads counter clockwise.)
if (normals[orig.findIndex((o) => o === 8451)][2] < 0) {
  for (let t = 0; t < T; t++) {
    const tmp = tris[t * 3 + 1];
    tris[t * 3 + 1] = tris[t * 3 + 2];
    tris[t * 3 + 2] = tmp;
  }
  normals = computeNormals(P);
  console.log('flipped winding');
}

/* ---------- 4. skeleton joints (morphed helper vertices) ---------- */

const skel = JSON.parse(readFileSync(join(SRC, 'rigs', 'default.mhskel'), 'utf8'));
const joint = (name) => {
  const ids = skel.joints[name];
  const c = [0, 0, 0];
  for (const i of ids) {
    c[0] += pos[i][0] / ids.length;
    c[1] += pos[i][1] / ids.length;
    c[2] += pos[i][2] / ids.length;
  }
  return c;
};
const head = (b) => joint(`${b}____head`);
const tail = (b) => joint(`${b}____tail`);

/** Our bones, in the order of the skin indices. Same names as BONE_IDS in anatomy.ts. */
const BONE_NAMES = ['lower', 'upper', 'neck', 'head', 'upperArmR', 'upperArmL', 'foreArmR', 'foreArmL', 'handR', 'handL', 'thighR', 'thighL', 'shinR', 'shinL', 'footR', 'footL'];
const B = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i]));
const FORWARD = [0, 0, 1];

// Rest joints of our small skeleton, in metres.
const J = {};
for (const s of ['R', 'L']) {
  J[`hip${s}`] = head(`upperleg01.${s}`);
  J[`knee${s}`] = head(`lowerleg01.${s}`);
  J[`shoulder${s}`] = head(`upperarm01.${s}`);
  J[`elbow${s}`] = head(`lowerarm01.${s}`);
  J[`wrist${s}`] = head(`wrist.${s}`);
}
J.pelvis = lerp3(J.hipR, J.hipL, 0.5);
J.skull = head('head');
// The chest joint sits at shoulder height on the spine (the engine puts the shoulders at the chest joint).
const spinePts = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].map(head).concat([head('neck01'), head('neck02'), head('neck03')]);
const spineAt = (y) => {
  for (let i = 0; i < spinePts.length - 1; i++) {
    const a = spinePts[i];
    const b = spinePts[i + 1];
    if (y >= a[1] && y <= b[1]) return [0, y, lerp3(a, b, (y - a[1]) / (b[1] - a[1]))[2]];
  }
  return [0, y, spinePts[spinePts.length - 1][2]];
};
const shoulderY = (J.shoulderR[1] + J.shoulderL[1]) / 2;
J.chest = spineAt(shoulderY);
J.mid = spineAt((J.pelvis[1] + J.chest[1]) / 2);
// Ankle: the engine keeps the ankle 5.8 cm above the sole, so the origin of the foot sits there.
const SOLE_DROP = 0.058;
for (const s of ['R', 'L']) {
  const a = head(`foot.${s}`);
  J[`ankle${s}`] = [a[0], SOLE_DROP, a[2]];
}
console.log('rest joints (m):');
for (const k of ['pelvis', 'mid', 'chest', 'skull', 'hipL', 'kneeL', 'ankleL', 'shoulderL', 'elbowL', 'wristL']) console.log(`  ${k.padEnd(10)}${J[k].map((x) => x.toFixed(3)).join(' ')}`);

/* ---------- 5. rest frames, built like the engine builds its frames (anatomy.ts orient) ---------- */

function frame(o, dir, hint, length) {
  const y = norm(dir);
  let z = perpTo(hint, y);
  if (len(z) < 1e-4) z = perpTo(FORWARD, y);
  z = norm(z, FORWARD);
  const x = cross(y, z);
  return { o, x, y, z, len: length ?? len(dir) };
}

/** Direction the middle joint of a limb sticks out (see bendDirection in anatomy.ts). */
function bend(root, mid, end) {
  const n = norm(sub(end, root));
  return norm(perpTo(sub(mid, root), n), [0, 0, -1]);
}

const frames = new Array(BONE_NAMES.length);
frames[B.lower] = frame(J.pelvis, sub(J.mid, J.pelvis), FORWARD);
frames[B.upper] = frame(J.mid, sub(J.chest, J.mid), FORWARD);
frames[B.neck] = frame(J.chest, sub(J.skull, J.chest), FORWARD);
// The head is modelled upright: engine and head share the neck's orientation, so rest is world aligned.
frames[B.head] = { o: J.skull, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], len: 0.2 };
for (const s of ['R', 'L']) {
  const armHint = mul(bend(J[`shoulder${s}`], J[`elbow${s}`], J[`wrist${s}`]), -1);
  frames[B[`upperArm${s}`]] = frame(J[`shoulder${s}`], sub(J[`elbow${s}`], J[`shoulder${s}`]), armHint);
  frames[B[`foreArm${s}`]] = frame(J[`elbow${s}`], sub(J[`wrist${s}`], J[`elbow${s}`]), armHint);
  // Hand: fingers along the middle finger, z = back of the hand (thumb side decides it).
  const w = J[`wrist${s}`];
  const fingerDir = norm(sub(tail(`finger3-3.${s}`), w));
  const thumb = norm(perpTo(sub(head(`finger1-1.${s}`), head(`finger5-1.${s}`)), fingerDir));
  const back = s === 'L' ? cross(thumb, fingerDir) : cross(fingerDir, thumb);
  frames[B[`hand${s}`]] = frame(w, fingerDir, back, 0.18);
  frames[B[`thigh${s}`]] = frame(J[`hip${s}`], sub(J[`knee${s}`], J[`hip${s}`]), FORWARD);
  frames[B[`shin${s}`]] = frame(J[`knee${s}`], sub(J[`ankle${s}`], J[`knee${s}`]), FORWARD);
  // Foot: flat on the ground, toes forwards, top of the foot up.
  frames[B[`foot${s}`]] = { o: J[`ankle${s}`], x: cross([0, 0, 1], [0, 1, 0]), y: [0, 0, 1], z: [0, 1, 0], len: 0.19 };
}
// Bones whose length the retargeting scales to the engine's bone length (the others keep their size).
const restLen = frames.map((f) => f.len);
console.log('rest bone lengths (m):', BONE_NAMES.map((n, i) => `${n} ${restLen[i].toFixed(3)}`).join(', '));
const toLocal = (v, f) => {
  const d = sub(v, f.o);
  return [dot(d, f.x), dot(d, f.y), dot(d, f.z)];
};

/* ---------- 6. skin weights onto our bones ---------- */

const weightsJson = JSON.parse(readFileSync(join(SRC, 'rigs', 'default_weights.mhw'), 'utf8')).weights;
const NB = BONE_NAMES.length;
const SW = new Float32Array(N * NB);
function ourBone(name) {
  const side = name.endsWith('.L') ? 'L' : name.endsWith('.R') ? 'R' : '';
  if (name === 'root' || name.startsWith('pelvis.')) return 'lower';
  if (/^spine0[1-5]$/.test(name)) return 'spine';
  if (/^(clavicle|shoulder01|breast)\./.test(name)) return 'upper';
  if (/^neck0[1-3]$/.test(name)) return 'neck';
  if (/^upperarm0[12]\./.test(name)) return `upperArm${side}`;
  if (/^lowerarm0[12]\./.test(name)) return `foreArm${side}`;
  if (/^(wrist|metacarpal\d|finger\d-\d)\./.test(name)) return `hand${side}`;
  if (/^upperleg0[12]\./.test(name)) return `thigh${side}`;
  if (/^lowerleg0[12]\./.test(name)) return `shin${side}`;
  if (/^(foot|toe\d-\d)\./.test(name)) return `foot${side}`;
  return 'head'; // face, jaw, tongue, eyes, ...
}
// The two torso bones share the spine: blend over 14 cm around the middle joint.
const MID_Y = J.mid[1];
for (const [bone, list] of Object.entries(weightsJson)) {
  const target = ourBone(bone);
  for (const [oi, w] of list) {
    const v = remap.get(oi);
    if (v === undefined) continue;
    if (target === 'spine') {
      const up = smooth(MID_Y - 0.07, MID_Y + 0.07, P[v][1]);
      SW[v * NB + B.upper] += w * up;
      SW[v * NB + B.lower] += w * (1 - up);
    } else SW[v * NB + B[target]] += w;
  }
}
const dominant = new Int8Array(N);
const skinIdx = new Uint8Array(N * 4);
const skinW = new Uint8Array(N * 4);
for (let v = 0; v < N; v++) {
  const row = [];
  for (let b = 0; b < NB; b++) if (SW[v * NB + b] > 0) row.push([b, SW[v * NB + b]]);
  row.sort((a, b) => b[1] - a[1]);
  if (!row.length) row.push([B.upper, 1]);
  dominant[v] = row[0][0];
  const top = row.slice(0, 4);
  const sum = top.reduce((s, r) => s + r[1], 0);
  let acc = 0;
  top.forEach(([b, w], k) => {
    const q = k === top.length - 1 ? 255 - acc : Math.round((w / sum) * 255);
    skinIdx[v * 4 + k] = b;
    skinW[v * 4 + k] = Math.max(0, q);
    acc += q;
  });
}
const wOf = (v, b) => SW[v * NB + b];

/* ---------- 7. shaping: smooth where an anatomy mannequin has no detail ---------- */

function laplacian(points, subset, iterations, lambda) {
  const mask = new Float32Array(N);
  for (const [i, w] of subset) mask[i] = w;
  let cur = points.map((p) => p.slice());
  for (let it = 0; it < iterations; it++) {
    const next = cur.map((p) => p.slice());
    for (let v = 0; v < N; v++) {
      if (!mask[v]) continue;
      const avg = [0, 0, 0];
      for (const n of nbr[v]) {
        avg[0] += cur[n][0];
        avg[1] += cur[n][1];
        avg[2] += cur[n][2];
      }
      const k = 1 / nbr[v].length;
      const l = lambda * mask[v];
      next[v] = [cur[v][0] + (avg[0] * k - cur[v][0]) * l, cur[v][1] + (avg[1] * k - cur[v][1]) * l, cur[v][2] + (avg[2] * k - cur[v][2]) * l];
    }
    cur = next;
  }
  for (let v = 0; v < N; v++) points[v] = cur[v];
}
/** Smoothing that keeps the volume (alternating shrink and inflate steps), so a smoothed foot does not get thin. */
function taubin(points, subset, iterations) {
  for (let it = 0; it < iterations; it++) {
    laplacian(points, subset, 1, 0.5);
    laplacian(points, subset, 1, -0.53);
  }
}
const near = (point, radius, falloff = radius * 0.5) => {
  const out = [];
  for (let v = 0; v < N; v++) {
    const d = dist(P[v], point);
    if (d < radius + falloff) out.push([v, 1 - smooth(radius, radius + falloff, d)]);
  }
  return out;
};

// Nipples: flatten (the breast bones end exactly there).
for (const s of ['L', 'R']) {
  const nip = pos[skel.joints[`breast.${s}____tail`][0]];
  taubin(P, near(nip, 0.04, 0.025), 30);
}

/* ---------- 8. face and feet: a calm mannequin (no eye sockets, no lips, no single toes) ---------- */

const eyeC = lerp3(head('eye.L'), head('eye.R'), 0.5);
{
  // Chin to brow, front of the head only. The nose keeps most of its shape.
  const faceSet = [];
  for (let v = 0; v < N; v++) {
    const p = P[v];
    if (dominant[v] !== B.head || p[2] < 0.085 || p[1] < J.skull[1] - 0.095 || p[1] > eyeC[1] + 0.045) continue;
    const nose = Math.abs(p[0]) < 0.024 && p[1] > J.skull[1] - 0.03 && p[1] < eyeC[1] - 0.004;
    const edge = smooth(0.085, 0.1, p[2]) * smooth(J.skull[1] - 0.095, J.skull[1] - 0.075, p[1]);
    faceSet.push([v, (nose ? 0.18 : 1) * edge]);
  }
  taubin(P, faceSet, 26);
  // Eyes and mouth: plain smoothing, so the lids and lips fade into the face.
  const detail = [];
  for (let v = 0; v < N; v++) {
    const p = P[v];
    if (dominant[v] !== B.head || p[2] < 0.085) continue;
    const eyes = Math.abs(p[1] - eyeC[1]) < 0.03 && Math.abs(p[0]) > 0.012 && Math.abs(p[0]) < 0.07;
    const mouth = Math.abs(p[1] - (J.skull[1] - 0.04)) < 0.025 && Math.abs(p[0]) < 0.05;
    if (eyes || mouth) detail.push([v, 1]);
  }
  laplacian(P, detail, 10, 0.55);
  // Feet: one smooth shape instead of five toes (the shoes are drawn on top).
  const footSet = [];
  for (let v = 0; v < N; v++) {
    const w = wOf(v, B.footR) + wOf(v, B.footL);
    if (w > 0.02) footSet.push([v, Math.min(1, w)]);
  }
  taubin(P, footSet, 24);
}
normals = computeNormals(P);

/* ---------- 9. shorts and shoes: a shell pushed out of the body plus signed distances ---------- */

const upAxis = frames[B.lower].y;
const waistPoint = add(J.pelvis, mul(upAxis, 0.07));
const hemAt = {};
for (const s of ['R', 'L']) {
  const f = frames[B[`thigh${s}`]];
  hemAt[s] = { p: add(f.o, mul(f.y, f.len * 0.56)), axis: f.y };
}
// Shoe line: a little above the ankle, square to the shin.
const shoeAt = {};
for (const s of ['R', 'L']) {
  const f = frames[B[`shin${s}`]];
  shoeAt[s] = { p: add(J[`ankle${s}`], mul(f.y, -0.055)), axis: f.y };
}
const gShorts = new Float32Array(N); // < 0 inside the shorts
const gShoes = new Float32Array(N); // < 0 inside the shoes
const SHORT_BONES = new Set([B.lower, B.thighR, B.thighL]);
for (let v = 0; v < N; v++) {
  const p = P[v];
  const d = dominant[v];
  const side = p[0] >= 0 ? 'L' : 'R';
  gShorts[v] = 1;
  if (SHORT_BONES.has(d) || (d === B.upper && p[1] < waistPoint[1] + 0.02)) {
    const dWaist = dot(sub(p, waistPoint), upAxis);
    const hem = hemAt[side];
    const dHem = dot(sub(p, hem.p), hem.axis);
    gShorts[v] = Math.max(dWaist, dHem);
  }
}
// gShoes: signed distance along the shin axis measured from the shoe line, negative towards the foot.
for (let v = 0; v < N; v++) {
  const d = dominant[v];
  if (d === B.footR || d === B.footL || d === B.shinR || d === B.shinL) {
    const sh = shoeAt[P[v][0] >= 0 ? 'L' : 'R'];
    // The shin axis points from the knee to the ankle: positive towards the foot, so negate (inside = negative).
    gShoes[v] = -dot(sub(P[v], sh.p), sh.axis);
    if (d === B.footR || d === B.footL) gShoes[v] = Math.min(gShoes[v], -0.004);
  } else gShoes[v] = 1;
}
// Flatten what lies under the shorts, then push the shell out of the skin.
laplacian(
  P,
  Array.from({ length: N }, (_, v) => [v, gShorts[v] < -0.01 ? 1 : 0]).filter((e) => e[1] > 0),
  4,
  0.5,
);
normals = computeNormals(P);
const SHORTS_OFFSET = 0.0075;
const SHOE_OFFSET = 0.0055;
for (let v = 0; v < N; v++) {
  let off = 0;
  if (gShorts[v] < 0) off = Math.max(off, SHORTS_OFFSET * smooth(0, -0.016, gShorts[v]));
  if (gShoes[v] < 0) off = Math.max(off, SHOE_OFFSET * smooth(0, -0.012, gShoes[v]) * (1 - 0.8 * Math.max(0, -normals[v][1])));
  if (off > 0) P[v] = add(P[v], mul(normals[v], off));
}
normals = computeNormals(P);

/* ---------- 10. cavity: valleys dark, ridges bright (makes the muscle form read) ---------- */

const cavRaw = new Float32Array(N);
{
  // Two scales: the neighbours, and the neighbours of the neighbours.
  const avg1 = P.map((_, v) => {
    const a = [0, 0, 0];
    for (const n of nbr[v]) {
      a[0] += P[n][0];
      a[1] += P[n][1];
      a[2] += P[n][2];
    }
    return mul(a, 1 / nbr[v].length);
  });
  for (let v = 0; v < N; v++) {
    const a2 = [0, 0, 0];
    for (const n of nbr[v]) {
      a2[0] += avg1[n][0];
      a2[1] += avg1[n][1];
      a2[2] += avg1[n][2];
    }
    const wide = mul(a2, 1 / nbr[v].length);
    cavRaw[v] = dot(sub(avg1[v], P[v]), normals[v]) * 0.6 + dot(sub(wide, P[v]), normals[v]) * 0.4;
  }
}
const cavSorted = [...cavRaw].map(Math.abs).sort((a, b) => a - b);
const cavScale = cavSorted[Math.floor(N * 0.97)] || 0.001;
const cavity = new Uint8Array(N);
for (let v = 0; v < N; v++) cavity[v] = Math.round(clamp(0.5 + (cavRaw[v] / cavScale) * 0.5, 0, 1) * 255);

/* ---------- 11. muscle masks ---------- */

const MUSCLE_NAMES = ['chest', 'triceps', 'shoulders', 'biceps', 'back', 'lowerback', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings', 'calves', 'hipflexors'];
const masks = Object.fromEntries(MUSCLE_NAMES.map((m) => [m, new Float32Array(N)]));
const torsoLo = J.pelvis[1];
const torsoHi = J.chest[1];
const hFrac = (y) => (y - torsoLo) / (torsoHi - torsoLo); // 0 at the hip joints, 1 at the shoulder joints
const band = (a0, a1, b0, b1, x) => smooth(a0, a1, x) * (1 - smooth(b0, b1, x));
for (let v = 0; v < N; v++) {
  const p = P[v];
  const n = normals[v];
  const d = dominant[v];
  const ax = Math.abs(p[0]);
  const side = p[0] >= 0 ? 'L' : 'R';
  const h = hFrac(p[1]);
  const front = smooth(0.1, 0.6, n[2]);
  const back = smooth(0.1, 0.6, -n[2]);
  const inTorso = d === B.lower || d === B.upper;

  if (inTorso || d === B.neck) {
    masks.chest[v] = inTorso ? front * band(0.62, 0.8, 1.05, 1.2, h) * (1 - smooth(0.15, 0.22, ax)) : 0;
    masks.abs[v] = inTorso ? front * band(0.04, 0.2, 0.7, 0.8, h) * (1 - smooth(0.07, 0.115, ax)) : 0;
    masks.obliques[v] = inTorso ? smooth(0.2, 0.6, Math.abs(n[0])) * band(0.12, 0.28, 0.68, 0.8, h) : 0;
    masks.lowerback[v] = inTorso ? back * band(0.1, 0.22, 0.52, 0.64, h) * (1 - smooth(0.07, 0.12, ax)) : 0;
    // Upper back: shoulder blades and lats, plus the trapezius slope up to the neck.
    const lats = smooth(0.35, 0.55, h) * (1 - smooth(0.9, 1.1, h)) * (1 - smooth(0.17, 0.23, ax));
    const traps = smooth(0.85, 1.0, h) * (1 - smooth(0.12, 0.2, ax)) * (d === B.neck ? 0.9 : 1) * smooth(-0.3, 0.4, -n[2] + n[1] * 0.8);
    masks.back[v] = Math.max(back * lats * (1 - 0.5 * smooth(0.12, 0.2, ax) * 0), traps * 0.9);
    // Glutes and hip flexors, on the pelvis part of the torso.
    const cx = side === 'L' ? 0.085 : -0.085;
    masks.glutes[v] = back * Math.exp(-(((p[0] - cx) / 0.075) ** 2 + ((p[1] - (J.pelvis[1] - 0.045)) / 0.085) ** 2)) * 1.2;
    masks.hipflexors[v] = front * Math.exp(-(((ax - 0.085) / 0.05) ** 2 + ((p[1] - (J.pelvis[1] - 0.005)) / 0.05) ** 2));
  }
  // Shoulders (deltoids): around the shoulder joint, torso and upper arm alike.
  for (const s of ['R', 'L']) {
    const S = J[`shoulder${s}`];
    const c = [S[0] + (s === 'L' ? 0.012 : -0.012), S[1] + 0.012, S[2]];
    const dd = Math.hypot((p[0] - c[0]) * 0.85, p[1] - c[1], (p[2] - c[2]) * 0.8);
    if (d === B.upper || d === B.upperArmL || d === B.upperArmR || d === B.neck) {
      const onSide = (side === s ? 1 : 0) * (1 - smooth(0.045, 0.095, dd));
      masks.shoulders[v] = Math.max(masks.shoulders[v], onSide * smooth(S[1] - 0.115, S[1] - 0.03, p[1]));
    }
  }
  // Limb muscles in the local frames of their bones.
  for (const s of ['R', 'L']) {
    if (d === B[`upperArm${s}`]) {
      const f = frames[B[`upperArm${s}`]];
      const [lx, ly, lz] = toLocal(p, f);
      const t = ly / f.len;
      const az = Math.abs(Math.atan2(lx, lz));
      const env = band(0.1, 0.3, 0.78, 0.93, t);
      masks.biceps[v] = env * (1 - smooth(0.9, 1.5, az));
      masks.triceps[v] = env * smooth(1.55, 2.3, az);
    }
    if (d === B[`thigh${s}`]) {
      const f = frames[B[`thigh${s}`]];
      const [lx, ly, lz] = toLocal(p, f);
      const t = ly / f.len;
      const az = Math.abs(Math.atan2(lx, lz));
      masks.quads[v] = band(0.1, 0.25, 0.8, 0.95, t) * (1 - smooth(1.0, 1.7, az));
      masks.hamstrings[v] = band(0.14, 0.3, 0.82, 0.95, t) * smooth(1.45, 2.3, az);
      masks.hipflexors[v] = Math.max(masks.hipflexors[v], (1 - smooth(0.0, 0.2, t)) * (1 - smooth(0.5, 1.2, az)) * 0.9);
      masks.glutes[v] = Math.max(masks.glutes[v], (1 - smooth(0.02, 0.22, t)) * smooth(1.8, 2.6, az) * 0.9);
    }
    if (d === B[`shin${s}`]) {
      const f = frames[B[`shin${s}`]];
      const [lx, ly, lz] = toLocal(p, f);
      const t = ly / f.len;
      const az = Math.abs(Math.atan2(lx, lz));
      masks.calves[v] = band(0.05, 0.2, 0.62, 0.84, t) * smooth(1.5, 2.4, az);
    }
  }
}
// Soft edges: average over the neighbours a few times, then clip.
for (const m of MUSCLE_NAMES) {
  let cur = masks[m];
  for (let it = 0; it < 4; it++) {
    const next = new Float32Array(N);
    for (let v = 0; v < N; v++) {
      let sum = cur[v] * 2;
      for (const n of nbr[v]) sum += cur[n];
      next[v] = sum / (nbr[v].length + 2);
    }
    cur = next;
  }
  let peak = 0;
  for (let v = 0; v < N; v++) peak = Math.max(peak, cur[v]);
  for (let v = 0; v < N; v++) cur[v] = clamp((cur[v] / (peak || 1)) * 1.15, 0, 1);
  masks[m] = cur;
}

/* ---------- 12. write ---------- */

const align4 = (n) => (n + 3) & ~3;
const blobs = [];
const table = {};
let cursor = 0;
function blob(name, array) {
  const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  table[name] = { offset: cursor, bytes: bytes.length, type: array.constructor.name };
  blobs.push(bytes);
  cursor += align4(bytes.length);
}
const POS_SCALE = 16384;
const posQ = new Int16Array(N * 3);
for (let v = 0; v < N; v++) for (let k = 0; k < 3; k++) posQ[v * 3 + k] = Math.round(P[v][k] * POS_SCALE);
const CLOTH_SCALE = 10000; // 0.1 mm
const clothQ = new Int16Array(N * 2);
for (let v = 0; v < N; v++) {
  clothQ[v * 2] = Math.round(clamp(gShorts[v], -3, 3) * CLOTH_SCALE);
  clothQ[v * 2 + 1] = Math.round(clamp(gShoes[v], -3, 3) * CLOTH_SCALE);
}
blob('position', posQ);
blob('index', Uint16Array.from(tris));
blob('skinIndex', skinIdx);
blob('skinWeight', skinW);
blob('cloth', clothQ);
blob('cavity', cavity);
const maskTable = {};
for (const m of MUSCLE_NAMES) {
  const idx = [];
  const val = [];
  for (let v = 0; v < N; v++) {
    const q = Math.round(masks[m][v] * 255);
    if (q > 2) {
      idx.push(v);
      val.push(q);
    }
  }
  maskTable[m] = idx.length;
  blob(`mask.${m}.index`, Uint16Array.from(idx));
  blob(`mask.${m}.value`, Uint8Array.from(val));
}

const header = {
  version: 1,
  source: 'MakeHuman base assets, CC0 1.0 (makehumancommunity/makehuman)',
  vertices: N,
  triangles: T,
  positionScale: POS_SCALE,
  clothScale: CLOTH_SCALE,
  bones: BONE_NAMES.map((name, i) => ({
    name,
    o: frames[i].o.map((x) => +x.toFixed(5)),
    x: frames[i].x.map((x) => +x.toFixed(6)),
    y: frames[i].y.map((x) => +x.toFixed(6)),
    z: frames[i].z.map((x) => +x.toFixed(6)),
    len: +restLen[i].toFixed(5),
  })),
  masks: maskTable,
  blobs: table,
};
const headerBytes = new TextEncoder().encode(JSON.stringify(header));
const headerPad = align4(headerBytes.length);
const total = 8 + headerPad + cursor;
const out = new Uint8Array(total);
out.set([0x53, 0x4b, 0x42, 0x31], 0); // 'SKB1'
new DataView(out.buffer).setUint32(4, headerBytes.length, true);
out.set(headerBytes, 8);
let at = 8 + headerPad;
// Offsets in the table are relative to the start of the data section; rewrite them in place afterwards.
for (const b of blobs) {
  out.set(b, at);
  at += align4(b.length);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, out);
console.log(`wrote ${OUT}: ${(total / 1024).toFixed(0)} KB, ${N} vertices, ${T} triangles`);
console.log('mask vertex counts:', JSON.stringify(maskTable));
