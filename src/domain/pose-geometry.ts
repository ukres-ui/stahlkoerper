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
  /** Interior angle at the hip, 180 is a straight body. */
  body: number;
  /** Distance of the hip from the shoulder-ankle line in torso lengths; positive means sagging. */
  hipOffset: number;
  /** Angle of the body axis against the horizontal in degrees. */
  trunk: number;
  /** How far the nose hangs below the body line, in torso lengths. */
  headDrop: number;
  /** Lowest visibility of the points needed for counting. */
  visibility: number;
  side: Side;
  /** Nose to ankle distance as a share of the image width. */
  length: number;
  /** All needed points are inside the picture. */
  inFrame: boolean;
}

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
 * normalized axes have different scales.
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
  if (!shoulder || !elbow || !wrist || !hip || !knee || !ankle || !nose) return undefined;

  const visibility = Math.min(shoulder.v, elbow.v, wrist.v, hip.v, knee.v);
  const foot = ankle.v >= 0.5 ? ankle : knee;
  const torso = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y) || 1;
  const trunk = (Math.atan2(Math.abs(foot.y - shoulder.y), Math.abs(foot.x - shoulder.x)) * 180) / Math.PI;
  const inside = [shoulder, elbow, wrist, hip, ankle, nose].every(
    (p) => p.x >= -0.02 * width && p.x <= 1.02 * width && p.y >= -0.02 * height && p.y <= 1.02 * height,
  );

  return {
    elbow: angleAt(shoulder, elbow, wrist),
    body: angleAt(shoulder, hip, foot),
    hipOffset: (hip.y - lineY(shoulder, foot, hip.x)) / torso,
    trunk,
    headDrop: (nose.y - lineY(hip, shoulder, nose.x)) / torso,
    visibility,
    side,
    length: Math.hypot(nose.x - ankle.x, nose.y - ankle.y) / width,
    inFrame: inside && ankle.v >= 0.5,
  };
}

export interface SetupCheck {
  visible: boolean;
  distance: 'ok' | 'tooClose' | 'tooFar';
  horizontal: boolean;
  ready: boolean;
}

export function checkSetup(m: Measurement | undefined): SetupCheck {
  if (!m) return { visible: false, distance: 'tooFar', horizontal: false, ready: false };
  const visible = m.visibility >= 0.5 && m.inFrame;
  const distance = m.length > 0.92 ? 'tooClose' : m.length < 0.4 ? 'tooFar' : 'ok';
  const horizontal = m.trunk < 35;
  return { visible, distance, horizontal, ready: visible && distance === 'ok' && horizontal };
}
