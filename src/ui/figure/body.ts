/**
 * The skinned body of the 3D figure: reads the binary made by scripts/build-body.mjs (MakeHuman base
 * mesh, CC0) and holds the retargeting rules that fit it onto the app's own skeleton (anatomy.ts).
 * Pure data, no DOM and no three.js, so scripts/simulate-figure.ts can check it in plain node.
 */
import type { Muscle } from '../../domain/exercises';
import type { BoneId, Frame } from './anatomy';
import type { Vec } from './engine';

export interface BodyBone {
  id: BoneId;
  /** Rest frame in model space (metres, soles on y = 0, facing +z). Right handed, y along the bone. */
  o: Vec;
  x: Vec;
  y: Vec;
  z: Vec;
  /** Length of the bone in the rest pose. */
  len: number;
}

export interface MuscleMask {
  index: Uint16Array;
  value: Uint8Array;
}

export interface BodyAsset {
  vertices: number;
  triangles: number;
  /** Rest pose positions in metres. */
  position: Float32Array;
  index: Uint16Array;
  /** Four bone indices per vertex (order of `bones`). */
  skinIndex: Uint8Array;
  /** Four weights per vertex, 0..255 (sum 255). */
  skinWeight: Uint8Array;
  /** Per vertex, in metres: signed distance to the shorts (x) and the shoes (y); negative is covered. */
  cloth: Float32Array;
  /** Per vertex, 0..255: valleys dark, ridges bright, 128 flat. */
  cavity: Uint8Array;
  masks: Partial<Record<Muscle, MuscleMask>>;
  bones: BodyBone[];
}

interface Header {
  version: number;
  vertices: number;
  triangles: number;
  positionScale: number;
  clothScale: number;
  bones: { name: BoneId; o: Vec; x: Vec; y: Vec; z: Vec; len: number }[];
  masks: Record<string, number>;
  blobs: Record<string, { offset: number; bytes: number; type: string }>;
}

const MAGIC = 0x31424b53; // 'SKB1'

export function parseBody(buffer: ArrayBuffer): BodyAsset {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== MAGIC) throw new Error('not a body file');
  const headerLength = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, headerLength))) as Header;
  const dataStart = 8 + ((headerLength + 3) & ~3);
  const at = (name: string) => {
    const b = header.blobs[name];
    if (!b) throw new Error(`body file lacks ${name}`);
    return { start: dataStart + b.offset, bytes: b.bytes };
  };
  const n = header.vertices;

  const pos16 = at('position');
  const position = new Float32Array(n * 3);
  const q = new Int16Array(buffer, pos16.start, n * 3);
  for (let i = 0; i < n * 3; i++) position[i] = q[i]! / header.positionScale;

  const idx = at('index');
  const cl = at('cloth');
  const clothQ = new Int16Array(buffer, cl.start, n * 2);
  const cloth = new Float32Array(n * 2);
  for (let i = 0; i < n * 2; i++) cloth[i] = clothQ[i]! / header.clothScale;

  const si = at('skinIndex');
  const sw = at('skinWeight');
  const cv = at('cavity');
  const masks: Partial<Record<Muscle, MuscleMask>> = {};
  for (const name of Object.keys(header.masks)) {
    const i = at(`mask.${name}.index`);
    const v = at(`mask.${name}.value`);
    masks[name as Muscle] = {
      // Copies: the views into the file buffer must not keep the whole download alive.
      index: new Uint16Array(buffer.slice(i.start, i.start + i.bytes)),
      value: new Uint8Array(buffer.slice(v.start, v.start + v.bytes)),
    };
  }
  return {
    vertices: n,
    triangles: header.triangles,
    position,
    index: new Uint16Array(buffer.slice(idx.start, idx.start + idx.bytes)),
    skinIndex: new Uint8Array(buffer.slice(si.start, si.start + si.bytes)),
    skinWeight: new Uint8Array(buffer.slice(sw.start, sw.start + sw.bytes)),
    cloth,
    cavity: new Uint8Array(buffer.slice(cv.start, cv.start + cv.bytes)),
    masks,
    bones: header.bones.map((b) => ({ id: b.name, o: b.o, x: b.x, y: b.y, z: b.z, len: b.len })),
  };
}

/** Soft glow per vertex (0..1) for a set of working muscles: the strongest mask wins. */
export function glowField(body: BodyAsset, muscles: readonly Muscle[], out: Float32Array = new Float32Array(body.vertices)): Float32Array {
  out.fill(0);
  for (const m of muscles) {
    const mask = body.masks[m];
    if (!mask) continue;
    for (let i = 0; i < mask.index.length; i++) {
      const v = mask.index[i]!;
      const g = mask.value[i]! / 255;
      if (g > out[v]!) out[v] = g;
    }
  }
  return out;
}

/** Bones that keep their own size; all others are stretched along their axis to span the engine's joints. */
const KEEPS_SIZE: ReadonlySet<BoneId> = new Set(['head', 'handR', 'handL', 'footR', 'footL']);

/** Scale along the bone axis that makes the rest bone span the two joints the engine solved for. */
export function boneScale(bone: BodyBone, frame: Frame): number {
  if (KEEPS_SIZE.has(bone.id)) return 1;
  return frame.len > 1e-6 ? frame.len / bone.len : 1;
}

/** Rigid inverse of a rest frame as a row major 4x4 (what a skeleton calls the bone inverse). */
export function restInverse(b: BodyBone, out: number[]): void {
  const d = (a: Vec) => -(a[0] * b.o[0] + a[1] * b.o[1] + a[2] * b.o[2]);
  out[0] = b.x[0];
  out[1] = b.x[1];
  out[2] = b.x[2];
  out[3] = d(b.x);
  out[4] = b.y[0];
  out[5] = b.y[1];
  out[6] = b.y[2];
  out[7] = d(b.y);
  out[8] = b.z[0];
  out[9] = b.z[1];
  out[10] = b.z[2];
  out[11] = d(b.z);
  out[12] = 0;
  out[13] = 0;
  out[14] = 0;
  out[15] = 1;
}
