/** Turns pose landmarks into the few numbers the rep counter needs (chapter 6.3). */

export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface Measurement {
  /** Elbow angle in degrees, 180 is a straight arm. */
  elbow: number;
  /** Interior angle at the hip, 180 is a straight body. Only meaningful when `bodyKnown`. */
  body: number;
  /** Distance of the hip from the shoulder-foot line in torso lengths; positive means sagging. */
  hipOffset: number;
  /** Angle of the body axis against the horizontal in degrees. */
  trunk: number;
  /** How far the nose hangs below the body line, in torso lengths. */
  headDrop: number;
  /** Lowest visibility of shoulder, elbow and wrist: the arm decides whether counting is possible. */
  visibility: number;
  side: Side;
  /** Nose to foot distance as a share of the image width (estimated when the feet are hidden). */
  length: number;
  /** Shoulder, arm and hip are inside the picture. */
  inFrame: boolean;
  /** Hip and a foot or knee are seen, so the body line can be judged. Otherwise only the arms count. */
  bodyKnown: boolean;
  /** The ankle lies inside the picture. */
  feetInFrame: boolean;
  /** Which of the joints on the near side are currently seen. */
  seen: Record<'shoulder' | 'elbow' | 'wrist' | 'hip' | 'foot', boolean>;
}

/** A joint counts as seen from this visibility on. BlazePose reports low values for a person lying sideways. */
export const SEEN = 0.3;

export type Side = 'left' | 'right';

export const LM = {
  nose: 0,
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
} as const;

export const SKELETON: readonly [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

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
 * Landmarks are normalized (0..1). Angles are computed in pixel coordinates because the
 * normalized axes have different scales. Only the arm is required: the body line is judged
 * when hip and a foot or knee are seen, so cut-off feet do not stop the counting.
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
  };
}

export interface SetupCheck {
  /** Arm and torso are seen. */
  visible: boolean;
  /** The whole body fits in the picture. */
  distance: 'ok' | 'tooClose' | 'tooFar';
  horizontal: boolean;
  ready: boolean;
  seen?: Measurement['seen'];
}

export function checkSetup(m: Measurement | undefined): SetupCheck {
  if (!m) return { visible: false, distance: 'tooFar', horizontal: false, ready: false };
  const visible = m.visibility >= SEEN && m.inFrame;
  // Cut-off feet mean the body does not fit: too close, or the phone is held upright.
  const distance = m.length > 0.95 || !m.feetInFrame ? 'tooClose' : m.length < 0.35 ? 'tooFar' : 'ok';
  const horizontal = m.trunk < (m.bodyKnown ? 35 : 45);
  return { visible, distance, horizontal, ready: visible && distance === 'ok' && horizontal, seen: m.seen };
}
