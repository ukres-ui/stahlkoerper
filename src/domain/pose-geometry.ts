/** Turns pose landmarks into the few numbers the rep counter needs (chapter 6.3). */

export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

/** From which side the camera sees the person. */
export type View = 'side' | 'front' | 'back' | 'unknown';

/** What the counted angle comes from: the real elbow, or the height of shoulders and head. */
export type Source = 'arm' | 'height';

export interface Measurement {
  /** Elbow angle in degrees, 180 is a straight arm. With the source 'height' an equivalent angle. */
  elbow: number;
  /** Interior angle at the hip, 180 is a straight body. Only meaningful when `bodyKnown`. */
  body: number;
  /** Distance of the hip from the shoulder-foot line in torso lengths; positive means sagging. */
  hipOffset: number;
  /** Angle of the body axis against the horizontal in degrees. Zero when filmed from the front or back. */
  trunk: number;
  /** How far the nose hangs below the body line, in torso lengths. */
  headDrop: number;
  /** Visibility of whatever the count is based on: the arm, or the head and shoulders. */
  visibility: number;
  side: Side;
  /** Nose to foot distance as a share of the image width (estimated when the feet are hidden). */
  length: number;
  /** What is needed for counting is inside the picture. */
  inFrame: boolean;
  /** Hip and a foot or knee are seen, so the body line can be judged. Otherwise only the arms count. */
  bodyKnown: boolean;
  /** The ankle lies inside the picture. */
  feetInFrame: boolean;
  /** Which of the joints on the near side are currently seen. */
  seen: Record<'shoulder' | 'elbow' | 'wrist' | 'hip' | 'foot', boolean>;
  view: View;
  source: Source;
  /** How far the shoulders or head are below their highest point, in centimetres (estimated). */
  dropCm: number;
  /** Width of the shoulders as a share of the image width, zero when unknown. */
  shoulderShare: number;
  /** The head is seen. */
  headSeen: boolean;
}

/** A joint counts as seen from this visibility on. BlazePose reports low values for a person lying sideways. */
export const SEEN = 0.3;

export type Side = 'left' | 'right';

export const LM = {
  nose: 0,
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
} as const;

/** Landmarks of the head: nose, both eyes and both ears. */
export const HEAD = [0, 2, 5, 7, 8] as const;

export type BonePart = 'body' | 'face' | 'hand' | 'foot';

/** All lines of the drawn skeleton (BlazePose numbering). */
export const BONES: readonly { a: number; b: number; part: BonePart }[] = [
  { a: 11, b: 12, part: 'body' },
  { a: 11, b: 13, part: 'body' },
  { a: 13, b: 15, part: 'body' },
  { a: 12, b: 14, part: 'body' },
  { a: 14, b: 16, part: 'body' },
  { a: 11, b: 23, part: 'body' },
  { a: 12, b: 24, part: 'body' },
  { a: 23, b: 24, part: 'body' },
  { a: 23, b: 25, part: 'body' },
  { a: 25, b: 27, part: 'body' },
  { a: 24, b: 26, part: 'body' },
  { a: 26, b: 28, part: 'body' },
  { a: 0, b: 2, part: 'face' },
  { a: 0, b: 5, part: 'face' },
  { a: 2, b: 7, part: 'face' },
  { a: 5, b: 8, part: 'face' },
  { a: 9, b: 10, part: 'face' },
  { a: 15, b: 17, part: 'hand' },
  { a: 15, b: 19, part: 'hand' },
  { a: 15, b: 21, part: 'hand' },
  { a: 16, b: 18, part: 'hand' },
  { a: 16, b: 20, part: 'hand' },
  { a: 16, b: 22, part: 'hand' },
  { a: 27, b: 29, part: 'foot' },
  { a: 27, b: 31, part: 'foot' },
  { a: 29, b: 31, part: 'foot' },
  { a: 28, b: 30, part: 'foot' },
  { a: 28, b: 32, part: 'foot' },
  { a: 30, b: 32, part: 'foot' },
];

/** Joints that get a dot in the drawing. */
export const DOTS: readonly number[] = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24, 25, 26, 27, 28, 31, 32];

type P = { x: number; y: number };

/** Angle at `b` between the lines to `a` and `c` in degrees (appendix B). */
export function angleAt(a: P, b: P, c: P): number {
  const ux = a.x - b.x;
  const uy = a.y - b.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (len === 0) return 180;
  return (Math.acos(Math.min(1, Math.max(-1, (ux * vx + uy * vy) / len))) * 180) / Math.PI;
}

function visibilityOf(lm: Landmark[], side: Side): number {
  const ids = Object.values(LM[side]);
  return ids.reduce((a, i) => a + (lm[i]?.visibility ?? 0), 0) / ids.length;
}

/** Chooses the side facing the camera and only switches after a stable second. */
export class SideSelector {
  private side?: Side;
  private candidateSince?: number;

  pick(lm: Landmark[], t: number): Side {
    const better: Side = visibilityOf(lm, 'left') >= visibilityOf(lm, 'right') ? 'left' : 'right';
    if (!this.side) this.side = better;
    else if (better === this.side) this.candidateSince = undefined;
    else {
      this.candidateSince ??= t;
      if (t - this.candidateSince >= 1000) {
        this.side = better;
        this.candidateSince = undefined;
      }
    }
    return this.side;
  }

  reset() {
    this.side = undefined;
    this.candidateSince = undefined;
  }
}

/** y value of the line through a and b at position x. */
const lineY = (a: P, b: P, x: number) => (Math.abs(b.x - a.x) < 1e-3 ? a.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));

/**
 * Which way the person faces the camera, from one picture. From the side the two shoulders lie
 * almost on top of each other and the far one is often hidden. From the front or back they are
 * far apart, and the face tells the two apart.
 */
export function classifyView(lm: Landmark[], width: number, height: number): View {
  const at = (i: number) => {
    const p = lm[i];
    return p && (p.visibility ?? 0) >= SEEN ? { x: p.x * width, y: p.y * height } : undefined;
  };
  const ls = at(11);
  const rs = at(12);
  if (!ls && !rs) {
    // Only the head is seen. Both ears far apart and the nose between them mean a face looking at the camera.
    const nose = lm[0];
    const e1 = at(7);
    const e2 = at(8);
    if (nose && (nose.visibility ?? 0) >= 0.5 && e1 && e2 && Math.hypot(e1.x - e2.x, e1.y - e2.y) >= 0.035 * width) {
      return (lm[2]?.visibility ?? 0) >= 0.55 || (nose.visibility ?? 0) >= 0.6 ? 'front' : 'back';
    }
    return 'unknown';
  }
  // One shoulder only: the other one is hidden behind the body, so this is a side view.
  if (!ls || !rs) return 'side';
  const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y);
  const mid = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
  const lh = at(23);
  const rh = at(24);
  const hip = lh && rh ? { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 } : (lh ?? rh);
  let reference = hip ? Math.hypot(mid.x - hip.x, mid.y - hip.y) : 0;
  if (!reference) {
    // Without hips: the upper arm is a stable length in the picture.
    const e = at(13);
    const f = at(14);
    reference = e ? Math.hypot(e.x - ls.x, e.y - ls.y) * 1.6 : f ? Math.hypot(f.x - rs.x, f.y - rs.y) * 1.6 : 0;
  }
  if (!reference) return 'unknown';
  const ratio = sw / reference;
  if (ratio <= 0.5) return 'side';
  if (ratio < 0.8) return 'unknown';
  const face = ((lm[0]?.visibility ?? 0) + (lm[2]?.visibility ?? 0) + (lm[5]?.visibility ?? 0)) / 3;
  if (face >= 0.55) return 'front';
  if (face < 0.4) return 'back';
  // The person's left shoulder appears on the right of the picture when facing the camera.
  return ls.x > rs.x ? 'front' : 'back';
}

/**
 * Landmarks are normalized (0..1). Angles are computed in pixel coordinates because the
 * normalized axes have different scales. Only the arm is required: the body line is judged
 * when hip and a foot or knee are seen, so cut-off feet do not stop the counting.
 * The fields `view`, `source`, `dropCm` and `shoulderShare` are filled in by the PoseTracker.
 */
export function measure(lm: Landmark[], width: number, height: number, side: Side): Measurement | undefined {
  const ids = LM[side];
  const at = (i: number) => {
    const p = lm[i];
    return p ? { x: p.x * width, y: p.y * height, v: p.visibility ?? 0 } : undefined;
  };
  const shoulder = at(ids.shoulder);
  const elbow = at(ids.elbow);
  const wrist = at(ids.wrist);
  const hip = at(ids.hip);
  const knee = at(ids.knee);
  const ankle = at(ids.ankle);
  const nose = at(LM.nose);
  if (!shoulder || !elbow || !wrist || !hip) return undefined;

  const visibility = Math.min(shoulder.v, elbow.v, wrist.v);
  const foot = ankle && ankle.v >= SEEN ? ankle : knee && knee.v >= SEEN ? knee : undefined;
  const bodyKnown = hip.v >= SEEN && !!foot;
  const torso = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y) || 1;
  // Direction of the body: towards the feet, or towards the hip when they are hidden.
  const end = foot ?? hip;
  const trunk = (Math.atan2(Math.abs(end.y - shoulder.y), Math.abs(end.x - shoulder.x)) * 180) / Math.PI;
  const inside = (p: { x: number; y: number }) => p.x >= -0.02 * width && p.x <= 1.02 * width && p.y >= -0.02 * height && p.y <= 1.02 * height;

  // Length of the whole body in the picture, estimated from the hip when the feet cannot be used.
  const head = nose ?? shoulder;
  const far = ankle && ankle.v >= 0.1 ? ankle : undefined;
  const length = far ? Math.hypot(head.x - far.x, head.y - far.y) / width : Math.hypot(head.x - hip.x, head.y - hip.y) / 0.45 / width;

  return {
    elbow: angleAt(shoulder, elbow, wrist),
    body: bodyKnown ? angleAt(shoulder, hip, foot!) : 180,
    hipOffset: bodyKnown ? (hip.y - lineY(shoulder, foot!, hip.x)) / torso : 0,
    trunk,
    headDrop: bodyKnown && nose && nose.v >= SEEN ? (nose.y - lineY(hip, shoulder, nose.x)) / torso : 0,
    visibility,
    side,
    length,
    inFrame: [shoulder, elbow, wrist, hip].every(inside),
    bodyKnown,
    feetInFrame: !!ankle && inside(ankle),
    seen: {
      shoulder: shoulder.v >= SEEN,
      elbow: elbow.v >= SEEN,
      wrist: wrist.v >= SEEN,
      hip: hip.v >= SEEN,
      foot: !!foot,
    },
    view: 'side',
    source: 'arm',
    dropCm: 0,
    shoulderShare: 0,
    headSeen: (nose?.v ?? 0) >= SEEN,
  };
}

export interface SetupCheck {
  /** Arm and torso are seen (from the side), or head and shoulders (from the front or back). */
  visible: boolean;
  /** The whole body fits in the picture. */
  distance: 'ok' | 'tooClose' | 'tooFar';
  horizontal: boolean;
  ready: boolean;
  seen?: Measurement['seen'];
  view: View;
  source: Source;
}

export function checkSetup(m: Measurement | undefined): SetupCheck {
  if (!m) return { visible: false, distance: 'tooFar', horizontal: false, ready: false, view: 'unknown', source: 'arm' };
  const visible = m.visibility >= SEEN && m.inFrame;
  const faced = m.view === 'front' || m.view === 'back';
  let distance: SetupCheck['distance'];
  if (faced) {
    // Head and shoulders must fit with room to move down: the shoulders take up a tenth to half of the width.
    distance = m.shoulderShare > 0.55 ? 'tooClose' : m.shoulderShare > 0 && m.shoulderShare < 0.1 ? 'tooFar' : 'ok';
  } else {
    // Cut-off feet mean the body does not fit: too close, or the phone is held upright.
    distance = m.length > 0.95 || !m.feetInFrame ? 'tooClose' : m.length < 0.35 ? 'tooFar' : 'ok';
  }
  // From the front or back the body line cannot be told, the movement of head and shoulders decides.
  const horizontal = faced ? true : m.trunk < (m.bodyKnown ? 35 : 45);
  return { visible, distance, horizontal, ready: visible && distance === 'ok' && horizontal, seen: m.seen, view: m.view, source: m.source };
}
