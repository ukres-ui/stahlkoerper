/**
 * Key poses of the exercise figure. Units are metres. x points where the figure looks (for floor
 * exercises: towards the head), y is up, z is the figure's right side. Values given for the right
 * hand and foot are mirrored to the left unless a left value is set.
 */
import type { ExerciseId } from '../../domain/exercises';

export type V = readonly [number, number, number];

export interface Pose {
  /** Pelvis. */
  p: V;
  /** Chest (base of the neck). */
  c: V;
  /** Right hand and left hand targets. */
  h: V;
  hl?: V;
  /** Right foot and left foot targets. */
  f: V;
  fl?: V;
  /** Direction the elbows and knees bend towards. */
  e?: V;
  el?: V;
  k?: V;
  kl?: V;
  /** Offset of the middle of the spine (arching). */
  bend?: V;
  /** Extra offset of the head. */
  hd?: V;
  /** Direction of the shoulder line and the hip line (towards the right side). */
  side?: V;
  hipSide?: V;
}

export type Prop =
  | { type: 'box'; x: number; w: number; h: number; d?: number }
  | { type: 'wall'; x: number }
  | { type: 'bar'; x: number; y: number }
  | { type: 'rails'; x: number; y: number }
  | { type: 'weights' }
  | { type: 'wheel' }
  | { type: 'band'; anchor: V }
  | { type: 'rope' }
  | { type: 'bike' }
  | { type: 'rower' }
  | { type: 'kettlebell' };

export interface Motion {
  frames: Pose[];
  /** Duration of one full cycle in milliseconds. */
  ms: number;
  props?: Prop[];
  /** Camera yaw in degrees (0 = pure side view). */
  yaw?: number;
}

const merge = (base: Pose, patch: Partial<Pose>): Pose => ({ ...base, ...patch });
const loop = (ms: number, frames: Pose[], extra: Partial<Motion> = {}): Motion => ({ ms, frames, ...extra });
const hold = (pose: Pose, extra: Partial<Motion> = {}): Motion => ({
  ms: 3600,
  // A held position only breathes.
  frames: [pose, merge(pose, { c: [pose.c[0], pose.c[1] + 0.015, pose.c[2]] })],
  ...extra,
});

/* ---------- Push-ups ---------- */
const PUSH_TOP: Pose = {
  p: [-0.06, 0.4, 0],
  c: [0.4, 0.58, 0],
  h: [0.4, 0.04, 0.27],
  f: [-0.85, 0.08, 0.1],
  e: [-1, 0.2, 0.6],
  k: [0, -1, 0],
};
const PUSH_DOWN: Pose = merge(PUSH_TOP, { p: [0, 0.14, 0], c: [0.5, 0.17, 0] });

const pushMotion = (handZ: number, ms = 2600): Motion =>
  loop(ms, [merge(PUSH_TOP, { h: [0.4, 0.04, handZ] }), merge(PUSH_DOWN, { h: [0.4, 0.04, handZ] })]);

const KNEE_TOP: Pose = {
  p: [-0.04, 0.29, 0],
  c: [0.39, 0.54, 0],
  h: [0.4, 0.04, 0.27],
  f: [-0.72, 0.34, 0.1],
  e: [-1, 0.2, 0.6],
  k: [0.1, -1, 0],
};
const KNEE_DOWN: Pose = merge(KNEE_TOP, { p: [0.03, 0.12, 0], c: [0.5, 0.17, 0] });

/* ---------- Standing ---------- */
const STAND: Pose = {
  p: [0, 0.89, 0],
  c: [0.02, 1.39, 0],
  h: [0.04, 0.84, 0.26],
  f: [0.02, 0.06, 0.13],
  e: [-1, 0, 0.3],
  k: [1, 0, 0],
};
const SQUAT: Pose = merge(STAND, { p: [-0.25, 0.47, 0], c: [0.06, 0.86, 0], h: [0.56, 0.9, 0.16], e: [0, -1, 0.4] });

const LUNGE: Pose = {
  p: [-0.02, 0.54, 0],
  c: [0, 1.04, 0],
  h: [0.04, 0.55, 0.26],
  f: [0.4, 0.06, 0.12],
  fl: [-0.45, 0.12, -0.12],
  e: [-1, 0, 0.3],
  k: [1, 0.2, 0],
  kl: [0.4, -1, 0],
};

/* ---------- Lying on the back (head towards -x) ---------- */
const SUPINE: Pose = {
  p: [0, 0.11, 0],
  c: [-0.5, 0.11, 0],
  h: [0.02, 0.05, 0.28],
  f: [0.46, 0.05, 0.13],
  e: [0, 0, 1],
  k: [0, 1, 0],
};

/* ---------- Forearm plank ---------- */
const PLANK: Pose = {
  p: [-0.02, 0.24, 0],
  c: [0.47, 0.33, 0],
  h: [0.74, 0.04, 0.19],
  f: [-0.85, 0.08, 0.1],
  e: [-0.5, -1, 0.1],
  k: [0, -1, 0],
};

/* ---------- Hanging ---------- */
const HANG: Pose = {
  p: [0, 1.14, 0],
  c: [0, 1.64, 0],
  h: [0, 2.2, 0.3],
  f: [0.02, 0.32, 0.1],
  e: [0, -0.2, 1],
  k: [1, 0, 0],
};

const QUADRUPED: Pose = {
  p: [-0.25, 0.5, 0],
  c: [0.25, 0.55, 0],
  h: [0.27, 0.03, 0.2],
  f: [-0.68, 0.06, 0.13],
  e: [-1, 0, 0.1],
  k: [1, -0.6, 0],
};

const RUN_A: Pose = {
  p: [0, 0.9, 0],
  c: [0.09, 1.39, 0],
  h: [0.34, 1.18, 0.22],
  hl: [-0.2, 0.98, -0.24],
  f: [-0.38, 0.28, 0.1],
  fl: [0.36, 0.1, -0.1],
  e: [-1, -0.2, 0.2],
  k: [1, 0, 0],
};
const RUN_B: Pose = merge(RUN_A, {
  p: [0, 0.96, 0],
  c: [0.09, 1.45, 0],
  h: [0.04, 1.02, 0.25],
  hl: [0.06, 1.04, -0.25],
  f: [0.02, 0.34, 0.1],
  fl: [-0.06, 0.12, -0.1],
});
const mirrorSides = (pose: Pose): Pose => ({
  ...pose,
  h: pose.hl ? [pose.hl[0], pose.hl[1], -pose.hl[2]] : pose.h,
  hl: pose.hl ? [pose.h[0], pose.h[1], -pose.h[2]] : undefined,
  f: pose.fl ? [pose.fl[0], pose.fl[1], -pose.fl[2]] : pose.f,
  fl: pose.fl ? [pose.f[0], pose.f[1], -pose.f[2]] : undefined,
  k: pose.kl ?? pose.k,
  kl: pose.kl ? pose.k : undefined,
});
const runCycle = (ms: number): Motion => loop(ms, [RUN_A, RUN_B, mirrorSides(RUN_A), mirrorSides(RUN_B)]);

const bikeFrame = (angle: number): Pose => {
  const r = 0.17;
  const foot = (a: number, z: number): V => [0.2 + Math.cos(a) * r, 0.38 + Math.sin(a) * r, z];
  return {
    p: [-0.16, 0.9, 0],
    c: [0.2, 1.28, 0],
    h: [0.55, 1.02, 0.2],
    f: foot(angle, 0.12),
    fl: foot(angle + Math.PI, -0.12),
    e: [0, -1, 0.5],
    k: [1, 0.3, 0],
  };
};

export const MOTIONS: Record<ExerciseId, Motion> = {
  pushup_std: pushMotion(0.27),
  pushup_wide: pushMotion(0.46),
  pushup_diamond: pushMotion(0.07),
  pushup_knee: loop(2600, [KNEE_TOP, KNEE_DOWN]),
  pushup_incline: loop(
    2600,
    [
      merge(PUSH_TOP, { p: [-0.12, 0.64, 0], c: [0.28, 0.94, 0], h: [0.42, 0.49, 0.27], f: [-0.76, 0.06, 0.1] }),
      merge(PUSH_TOP, { p: [0.02, 0.45, 0], c: [0.48, 0.63, 0], h: [0.42, 0.49, 0.27], f: [-0.76, 0.06, 0.1] }),
    ],
    { props: [{ type: 'box', x: 0.52, w: 0.32, h: 0.45, d: 0.8 }] },
  ),
  pushup_wall: loop(
    2800,
    [
      merge(PUSH_TOP, { p: [0.21, 0.9, 0], c: [0.36, 1.37, 0], h: [0.86, 1.34, 0.26], f: [0.02, 0.07, 0.11], k: [1, 0, 0], e: [0, -1, 0.5] }),
      merge(PUSH_TOP, { p: [0.4, 0.84, 0], c: [0.64, 1.28, 0], h: [0.86, 1.34, 0.26], f: [0.02, 0.07, 0.11], k: [1, 0, 0], e: [0, -1, 0.5] }),
    ],
    { props: [{ type: 'wall', x: 0.9 }] },
  ),
  pushup_decline: loop(
    2800,
    [
      merge(PUSH_TOP, { p: [-0.08, 0.55, 0], c: [0.4, 0.59, 0], f: [-0.88, 0.52, 0.1] }),
      merge(PUSH_TOP, { p: [0, 0.32, 0], c: [0.48, 0.18, 0], f: [-0.82, 0.52, 0.1] }),
    ],
    { props: [{ type: 'box', x: -0.95, w: 0.32, h: 0.46, d: 0.5 }] },
  ),
  pushup_archer: loop(
    4400,
    [
      merge(PUSH_TOP, { h: [0.4, 0.04, 0.58] }),
      merge(PUSH_DOWN, { c: [0.5, 0.2, 0.3], p: [0, 0.16, 0.14], h: [0.4, 0.04, 0.58] }),
      merge(PUSH_TOP, { h: [0.4, 0.04, 0.58] }),
      merge(PUSH_DOWN, { c: [0.5, 0.2, -0.3], p: [0, 0.16, -0.14], h: [0.4, 0.04, 0.58] }),
    ],
    { yaw: 62 },
  ),
  pushup_pseudo: loop(3000, [
    merge(PUSH_TOP, { c: [0.45, 0.56, 0], h: [0.14, 0.04, 0.24] }),
    merge(PUSH_DOWN, { c: [0.52, 0.2, 0], h: [0.14, 0.04, 0.24] }),
  ]),

  dip_chair: loop(
    2800,
    [
      { p: [0.12, 0.47, 0], c: [0.04, 0.95, 0], h: [-0.1, 0.48, 0.24], f: [0.82, 0.06, 0.12], e: [-1, 0, 0.1], k: [0, 1, 0] },
      { p: [0.14, 0.24, 0], c: [0.08, 0.72, 0], h: [-0.1, 0.48, 0.24], f: [0.82, 0.06, 0.12], e: [-1, 0, 0.1], k: [0, 1, 0] },
    ],
    { props: [{ type: 'box', x: -0.26, w: 0.34, h: 0.45, d: 0.6 }] },
  ),
  dip_bar: loop(
    2800,
    [
      { p: [0, 1.12, 0], c: [0.02, 1.62, 0], h: [0.02, 1.07, 0.28], f: [-0.32, 0.55, 0.1], e: [-1, 0, 0.3], k: [1, -0.5, 0] },
      { p: [-0.02, 0.86, 0], c: [0.1, 1.34, 0], h: [0.02, 1.07, 0.28], f: [-0.36, 0.34, 0.1], e: [-1, 0, 0.3], k: [1, -0.5, 0] },
    ],
    { props: [{ type: 'rails', x: 0, y: 1.05 }] },
  ),

  plank: hold(PLANK),
  plank_knee: hold({ ...PLANK, p: [0.03, 0.2, 0], c: [0.48, 0.33, 0], f: [-0.66, 0.34, 0.1], k: [0.1, -1, 0] }),
  plank_reach: loop(
    4200,
    [PLANK, merge(PLANK, { hl: [0.74, 0.04, -0.19], h: [1.04, 0.38, 0.14] }), PLANK, merge(PLANK, { hl: [1.04, 0.38, -0.14] })],
    { yaw: 38 },
  ),
  plank_side: hold(
    {
      p: [-0.02, 0.34, 0],
      c: [0.47, 0.52, 0],
      // Right hand reaches up, left forearm rests on the floor.
      h: [0.47, 1.02, 0],
      hl: [0.47, 0.04, 0.28],
      f: [-0.85, 0.13, 0],
      fl: [-0.85, 0.05, 0],
      e: [-1, 0, 0],
      el: [0, -1, -0.2],
      k: [0, -1, 0],
      side: [0, 1, 0],
      hipSide: [0, 1, 0],
    },
    { yaw: 55 },
  ),

  crunch: loop(2400, [
    merge(SUPINE, { h: [-0.66, 0.14, 0.12], e: [0, 0, 1] }),
    merge(SUPINE, { c: [-0.4, 0.35, 0], h: [-0.52, 0.48, 0.12], bend: [0.02, -0.03, 0] }),
  ]),
  crunch_bicycle: loop(
    2800,
    [
      {
        p: [0, 0.11, 0],
        c: [-0.42, 0.33, 0],
        h: [-0.52, 0.48, 0.14],
        f: [0.82, 0.26, 0.12],
        fl: [0.2, 0.34, -0.12],
        e: [0, 0, 1],
        k: [0, 1, 0],
        side: [0.35, 0, 1],
      },
      {
        p: [0, 0.11, 0],
        c: [-0.42, 0.33, 0],
        h: [-0.52, 0.48, 0.14],
        f: [0.2, 0.34, 0.12],
        fl: [0.82, 0.26, -0.12],
        e: [0, 0, 1],
        k: [0, 1, 0],
        side: [-0.35, 0, 1],
      },
    ],
    { yaw: 30 },
  ),
  legraise: loop(3200, [
    merge(SUPINE, { f: [0.84, 0.13, 0.1] }),
    merge(SUPINE, { f: [0.14, 0.94, 0.1], k: [-1, 0.5, 0] }),
  ]),
  legraise_bent: loop(2800, [merge(SUPINE, { f: [0.5, 0.12, 0.12] }), merge(SUPINE, { f: [0.34, 0.55, 0.12], k: [-0.4, 1, 0] })]),
  hanging_kneeraise: loop(2800, [HANG, merge(HANG, { f: [0.36, 0.95, 0.1], k: [0.6, 1, 0], p: [-0.03, 1.15, 0] })], {
    props: [{ type: 'bar', x: 0, y: 2.22 }],
  }),
  hanging_legraise: loop(3400, [HANG, merge(HANG, { f: [0.8, 1.32, 0.1], k: [0, 1, 0], p: [-0.08, 1.16, 0] })], {
    props: [{ type: 'bar', x: 0, y: 2.22 }],
  }),
  mountain: loop(900, [
    merge(PUSH_TOP, { f: [0.02, 0.2, 0.1], fl: [-0.85, 0.08, -0.1], k: [1, -0.2, 0], kl: [0, -1, 0] }),
    merge(PUSH_TOP, { f: [-0.85, 0.08, 0.1], fl: [0.02, 0.2, -0.1], k: [0, -1, 0], kl: [1, -0.2, 0] }),
  ]),
  deadbug: loop(
    4400,
    [
      merge(SUPINE, { h: [-0.5, 0.68, 0.18], f: [0.44, 0.47, 0.12] }),
      merge(SUPINE, { h: [-1.04, 0.16, 0.16], hl: [-0.5, 0.68, -0.18], f: [0.44, 0.47, 0.12], fl: [0.83, 0.17, -0.12] }),
      merge(SUPINE, { h: [-0.5, 0.68, 0.18], f: [0.44, 0.47, 0.12] }),
      merge(SUPINE, { h: [-0.5, 0.68, 0.18], hl: [-1.04, 0.16, -0.16], f: [0.83, 0.17, 0.12], fl: [0.44, 0.47, -0.12] }),
    ],
    { yaw: 28 },
  ),
  deadbug_weight: loop(
    4400,
    [
      merge(SUPINE, { h: [-0.5, 0.68, 0.14], f: [0.44, 0.47, 0.12] }),
      merge(SUPINE, { h: [-1.02, 0.18, 0.14], f: [0.44, 0.47, 0.12], fl: [0.83, 0.17, -0.12] }),
      merge(SUPINE, { h: [-0.5, 0.68, 0.14], f: [0.44, 0.47, 0.12] }),
      merge(SUPINE, { h: [-1.02, 0.18, 0.14], f: [0.83, 0.17, 0.12], fl: [0.44, 0.47, -0.12] }),
    ],
    { props: [{ type: 'weights' }], yaw: 28 },
  ),
  hollow_hold: hold({ ...SUPINE, c: [-0.47, 0.25, 0], h: [-1.0, 0.42, 0.2], f: [0.82, 0.33, 0.08] }),
  twist_russian: loop(
    2200,
    [
      { p: [0, 0.11, 0], c: [-0.28, 0.52, 0], h: [0.08, 0.3, 0.38], hl: [0.08, 0.3, 0.2], f: [0.5, 0.14, 0.08], e: [0, -1, 0.4], k: [0, 1, 0], side: [-0.5, 0, 1] },
      { p: [0, 0.11, 0], c: [-0.28, 0.52, 0], h: [0.08, 0.3, -0.2], hl: [0.08, 0.3, -0.38], f: [0.5, 0.14, 0.08], e: [0, -1, 0.4], k: [0, 1, 0], side: [0.5, 0, 1] },
    ],
    { yaw: 52 },
  ),
  ab_wheel: loop(
    3600,
    [
      { p: [-0.05, 0.5, 0], c: [0.31, 0.82, 0], h: [0.46, 0.14, 0.12], f: [-0.5, 0.2, 0.12], e: [-1, 0, 0.1], k: [0.3, -1, 0], bend: [-0.02, 0.05, 0] },
      { p: [0.3, 0.28, 0], c: [0.79, 0.26, 0], h: [1.33, 0.12, 0.12], f: [-0.5, 0.12, 0.12], e: [0, 1, 0.2], k: [0.1, -1, 0] },
    ],
    { props: [{ type: 'wheel' }] },
  ),

  squat: loop(2800, [STAND, SQUAT]),
  squat_box: loop(3000, [STAND, merge(SQUAT, { p: [-0.3, 0.55, 0], c: [0, 0.98, 0], h: [0.54, 1.0, 0.16] })], {
    props: [{ type: 'box', x: -0.38, w: 0.34, h: 0.46, d: 0.5 }],
  }),
  squat_jump: loop(1900, [
    STAND,
    SQUAT,
    merge(STAND, { p: [0, 1.16, 0], c: [0.02, 1.66, 0], h: [0.16, 2.2, 0.2], f: [-0.04, 0.34, 0.12], e: [-1, 0, 0.6] }),
  ]),
  squat_pistol_assist: loop(
    3200,
    [
      merge(STAND, { h: [0.5, 1.1, 0.2], hl: [0.1, 0.86, -0.26], fl: [0.22, 0.14, -0.12] }),
      merge(SQUAT, { h: [0.55, 0.9, 0.2], hl: [0.5, 0.7, -0.2], fl: [0.55, 0.28, -0.12], kl: [0, 1, 0] }),
    ],
    { props: [{ type: 'rails', x: 0.52, y: 0.98 }] },
  ),
  lunge: loop(3000, [merge(STAND, { fl: [-0.02, 0.06, -0.13] }), LUNGE]),
  lunge_walk: loop(4400, [merge(STAND, { fl: [-0.02, 0.06, -0.13] }), LUNGE, merge(STAND, { fl: [-0.02, 0.06, -0.13] }), mirrorSides({ ...LUNGE, hl: [0.04, 0.55, -0.26] })]),
  glute_bridge: loop(2600, [SUPINE, merge(SUPINE, { p: [0, 0.37, 0], c: [-0.45, 0.13, 0], hd: [0, 0.09, 0] })]),
  bridge_single: loop(2800, [
    merge(SUPINE, { fl: [0.74, 0.36, -0.12] }),
    merge(SUPINE, { p: [0, 0.37, 0], c: [-0.45, 0.13, 0], hd: [0, 0.09, 0], fl: [0.75, 0.62, -0.12] }),
  ]),
  db_goblet_squat: loop(3000, [merge(STAND, { h: [0.24, 1.2, 0.06], e: [0, -1, 0.5] }), merge(SQUAT, { h: [0.34, 0.74, 0.06], e: [0, -1, 0.5] })], {
    props: [{ type: 'weights' }],
  }),
  db_lunge: loop(3200, [merge(STAND, { fl: [-0.02, 0.06, -0.13] }), LUNGE], { props: [{ type: 'weights' }] }),
  kb_swing: loop(
    1900,
    [
      { p: [-0.22, 0.76, 0], c: [0.2, 1.04, 0], h: [-0.08, 0.5, 0.05], f: [0.03, 0.06, 0.2], e: [-1, 0, 0.2], k: [1, 0, 0] },
      merge(STAND, { h: [0.6, 1.32, 0.05], f: [0.03, 0.06, 0.2], p: [0.03, 0.9, 0], c: [-0.02, 1.4, 0] }),
    ],
    { props: [{ type: 'kettlebell' }] },
  ),
  wall_sit: hold(
    { p: [-0.1, 0.5, 0], c: [-0.1, 1.0, 0], h: [0.2, 0.61, 0.19], f: [0.33, 0.07, 0.13], e: [-1, -0.3, 0.5], k: [1, 0.6, 0] },
    { props: [{ type: 'wall', x: -0.27 }] },
  ),

  pullup: loop(3000, [HANG, merge(HANG, { p: [-0.03, 1.55, 0], c: [-0.05, 2.04, 0], f: [-0.18, 0.76, 0.1], e: [0.1, -1, 0.7] })], {
    props: [{ type: 'bar', x: 0, y: 2.22 }],
    yaw: 55,
  }),
  pullup_wide: loop(
    3200,
    [
      merge(HANG, { h: [0, 2.2, 0.5] }),
      merge(HANG, { h: [0, 2.2, 0.5], p: [-0.03, 1.52, 0], c: [-0.05, 2.0, 0], f: [-0.18, 0.74, 0.1], e: [0, -1, 1] }),
    ],
    { props: [{ type: 'bar', x: 0, y: 2.22 }], yaw: 70 },
  ),
  row_inverted: loop(
    2800,
    [
      { p: [-0.02, 0.32, 0], c: [0.46, 0.42, 0], h: [0.44, 0.94, 0.26], f: [-0.86, 0.06, 0.1], e: [-0.6, -1, 0.5], k: [0, 1, 0] },
      { p: [-0.05, 0.47, 0], c: [0.4, 0.72, 0], h: [0.44, 0.94, 0.26], f: [-0.86, 0.06, 0.1], e: [-0.6, -1, 0.5], k: [0, 1, 0] },
    ],
    { props: [{ type: 'bar', x: 0.44, y: 0.96 }], yaw: 26 },
  ),
  superman: loop(
    3200,
    [
      { p: [0, 0.13, 0], c: [0.5, 0.15, 0], h: [1.06, 0.07, 0.2], f: [-0.87, 0.09, 0.12], e: [0, 0, 1], k: [0, -1, 0] },
      { p: [0, 0.13, 0], c: [0.47, 0.27, 0], h: [1.04, 0.38, 0.22], f: [-0.84, 0.3, 0.12], e: [0, 0, 1], k: [0, -1, 0], bend: [0, -0.04, 0] },
    ],
    { yaw: 24 },
  ),
  towel_row: loop(
    2800,
    [
      { p: [-0.16, 0.8, 0], c: [-0.4, 1.23, 0], h: [0.16, 1.17, 0.12], f: [0.28, 0.06, 0.14], e: [-1, -0.2, 0.4], k: [1, 0.3, 0] },
      { p: [0.02, 0.86, 0], c: [-0.06, 1.35, 0], h: [0.18, 1.17, 0.12], f: [0.28, 0.06, 0.14], e: [-1, -0.2, 0.4], k: [1, 0.3, 0] },
    ],
    { props: [{ type: 'band', anchor: [0.72, 1.16, 0] }] },
  ),
  db_row: loop(
    2600,
    [
      { p: [-0.16, 0.8, 0], c: [0.3, 0.98, 0], h: [0.32, 0.46, 0.2], hl: [0.4, 0.47, -0.18], f: [0, 0.06, 0.18], e: [-1, 0.4, 0.3], k: [1, 0, 0] },
      { p: [-0.16, 0.8, 0], c: [0.3, 0.98, 0], h: [0.12, 0.88, 0.22], hl: [0.4, 0.47, -0.18], f: [0, 0.06, 0.18], e: [-1, 0.4, 0.3], k: [1, 0, 0] },
    ],
    { props: [{ type: 'weights' }, { type: 'box', x: 0.46, w: 0.4, h: 0.45, d: 0.3 }] },
  ),
  band_row: loop(
    2600,
    [
      { p: [-0.1, 0.12, 0], c: [-0.08, 0.62, 0], h: [0.45, 0.45, 0.14], f: [0.72, 0.14, 0.12], e: [-1, -0.3, 0.3], k: [0, 1, 0] },
      { p: [-0.1, 0.12, 0], c: [-0.16, 0.62, 0], h: [0.0, 0.36, 0.2], f: [0.72, 0.14, 0.12], e: [-1, -0.3, 0.3], k: [0, 1, 0] },
    ],
    { props: [{ type: 'band', anchor: [0.76, 0.16, 0] }] },
  ),
  band_pullapart: loop(
    2600,
    [
      merge(STAND, { h: [0.55, 1.34, 0.11], e: [0, -1, 0.2] }),
      merge(STAND, { h: [0.08, 1.34, 0.74], e: [0, -1, 0.2] }),
    ],
    { yaw: 70 },
  ),
  db_floor_press: loop(
    2800,
    [
      merge(SUPINE, { h: [-0.46, 0.66, 0.2], e: [0.4, -1, 0.8] }),
      merge(SUPINE, { h: [-0.4, 0.3, 0.34], e: [0.4, -1, 0.8] }),
    ],
    { props: [{ type: 'weights' }], yaw: 32 },
  ),
  db_shoulder_press: loop(
    2800,
    [
      merge(STAND, { h: [0.06, 1.46, 0.3], e: [0, -1, 0.8] }),
      merge(STAND, { h: [0.02, 1.96, 0.18], e: [0, -1, 0.8] }),
    ],
    { props: [{ type: 'weights' }], yaw: 48 },
  ),
  db_curl: loop(2400, [merge(STAND, { h: [0.08, 0.83, 0.25] }), merge(STAND, { h: [0.27, 1.34, 0.22], e: [-0.2, -1, 0.1] })], {
    props: [{ type: 'weights' }],
    yaw: 28,
  }),

  burpee: loop(3200, [
    STAND,
    merge(SQUAT, { p: [-0.2, 0.4, 0], c: [0.2, 0.66, 0], h: [0.4, 0.05, 0.24], f: [0.0, 0.07, 0.14] }),
    PUSH_TOP,
    merge(SQUAT, { p: [-0.2, 0.4, 0], c: [0.2, 0.66, 0], h: [0.4, 0.05, 0.24], f: [0.0, 0.07, 0.14] }),
    merge(STAND, { p: [0, 1.12, 0], c: [0.02, 1.62, 0], h: [0.1, 2.18, 0.2], f: [0, 0.3, 0.13], e: [-1, 0, 0.6] }),
  ]),
  jumping_jack: loop(
    1000,
    [
      merge(STAND, { h: [0.02, 0.84, 0.25], f: [0.02, 0.06, 0.09], e: [0, 0, 1], k: [1, 0, 0.1] }),
      merge(STAND, { p: [0, 0.86, 0], c: [0.02, 1.36, 0], h: [0.02, 1.94, 0.2], f: [0.02, 0.1, 0.4], e: [0, 0, 1], k: [1, 0, 0.1] }),
    ],
    { yaw: 82 },
  ),
  high_knees: loop(800, [
    merge(STAND, { h: [0.32, 1.2, 0.22], hl: [-0.14, 0.98, -0.24], f: [0.28, 0.5, 0.11], fl: [0, 0.06, -0.11], e: [-1, -0.2, 0.2] }),
    merge(STAND, { h: [-0.14, 0.98, 0.24], hl: [0.32, 1.2, -0.22], f: [0, 0.06, 0.11], fl: [0.28, 0.5, -0.11], e: [-1, -0.2, 0.2] }),
  ]),
  skater: loop(
    1800,
    [
      { p: [-0.1, 0.72, 0.34], c: [0.16, 1.15, 0.28], h: [-0.15, 0.85, 0.5], hl: [0.4, 1.05, 0.1], f: [0, 0.06, 0.45], fl: [-0.4, 0.28, 0.12], e: [-1, -0.2, 0.3], k: [1, 0, 0] },
      { p: [-0.1, 0.72, -0.34], c: [0.16, 1.15, -0.28], h: [0.4, 1.05, -0.1], hl: [-0.15, 0.85, -0.5], f: [-0.4, 0.28, -0.12], fl: [0, 0.06, -0.45], e: [-1, -0.2, 0.3], k: [1, 0, 0] },
    ],
    { yaw: 74 },
  ),
  run_easy: runCycle(1300),
  run_tempo: runCycle(1050),
  run_interval: runCycle(850),
  walk_brisk: loop(1500, [
    merge(STAND, { h: [0.22, 0.95, 0.24], hl: [-0.16, 0.9, -0.24], f: [-0.26, 0.1, 0.1], fl: [0.28, 0.08, -0.1] }),
    merge(STAND, { h: [0.03, 0.86, 0.25], hl: [0.03, 0.86, -0.25], f: [0.0, 0.16, 0.1], fl: [0.0, 0.06, -0.1] }),
    merge(STAND, { h: [-0.16, 0.9, 0.24], hl: [0.22, 0.95, -0.24], f: [0.28, 0.08, 0.1], fl: [-0.26, 0.1, -0.1] }),
    merge(STAND, { h: [0.03, 0.86, 0.25], hl: [0.03, 0.86, -0.25], f: [0.0, 0.06, 0.1], fl: [0.0, 0.16, -0.1] }),
  ]),
  rope: loop(
    640,
    [
      merge(STAND, { h: [0.14, 0.88, 0.38], f: [0.02, 0.06, 0.07], e: [-1, 0, 0.2] }),
      merge(STAND, { p: [0, 0.97, 0], c: [0.02, 1.47, 0], h: [0.14, 0.96, 0.38], f: [0.02, 0.18, 0.07], e: [-1, 0, 0.2] }),
    ],
    { props: [{ type: 'rope' }], yaw: 55 },
  ),
  bike: loop(1400, [bikeFrame(0), bikeFrame(Math.PI / 2), bikeFrame(Math.PI), bikeFrame((3 * Math.PI) / 2)], { props: [{ type: 'bike' }] }),
  rower: loop(
    2400,
    [
      { p: [-0.05, 0.36, 0], c: [0.2, 0.8, 0], h: [0.66, 0.6, 0.14], f: [0.46, 0.2, 0.12], e: [-1, -0.3, 0.3], k: [0, 1, 0] },
      { p: [-0.34, 0.36, 0], c: [-0.52, 0.83, 0], h: [-0.28, 0.55, 0.16], f: [0.46, 0.2, 0.12], e: [-1, -0.3, 0.3], k: [0, 1, 0] },
    ],
    { props: [{ type: 'rower' }] },
  ),

  mob_arm_circles: loop(
    2600,
    [
      merge(STAND, { h: [0.0, 1.98, 0.3], e: [-1, 0, 0.4] }),
      merge(STAND, { h: [0.55, 1.4, 0.3], e: [-1, 0, 0.4] }),
      merge(STAND, { h: [0.04, 0.84, 0.3], e: [-1, 0, 0.4] }),
      merge(STAND, { h: [-0.52, 1.4, 0.3], e: [-1, 0, 0.4] }),
    ],
    { yaw: 34 },
  ),
  mob_wrists: loop(2800, [QUADRUPED, merge(QUADRUPED, { p: [-0.14, 0.5, 0], c: [0.36, 0.52, 0] })]),
  mob_catcow: loop(4200, [
    merge(QUADRUPED, { bend: [0, 0.14, 0], hd: [0, -0.14, 0] }),
    merge(QUADRUPED, { bend: [0, -0.12, 0], hd: [0, 0.1, 0] }),
  ]),
  mob_hip_circles: loop(
    3000,
    [
      merge(STAND, { p: [0.12, 0.88, 0], h: [0.06, 0.96, 0.22], e: [-0.4, 0, 1] }),
      merge(STAND, { p: [0, 0.88, 0.14], h: [0.06, 0.96, 0.28], e: [-0.4, 0, 1] }),
      merge(STAND, { p: [-0.12, 0.88, 0], h: [0.06, 0.96, 0.22], e: [-0.4, 0, 1] }),
      merge(STAND, { p: [0, 0.88, -0.14], h: [0.06, 0.96, 0.18], e: [-0.4, 0, 1] }),
    ],
    { yaw: 60 },
  ),
  mob_lunge_rotation: loop(
    4200,
    [
      merge(LUNGE, { p: [-0.05, 0.42, 0], c: [0.36, 0.7, 0], h: [0.5, 0.06, 0.2], hl: [0.4, 0.06, -0.16] }),
      merge(LUNGE, { p: [-0.05, 0.42, 0], c: [0.36, 0.7, 0], h: [0.34, 1.3, 0.3], hl: [0.4, 0.06, -0.16], side: [0, 1, 0.5] }),
    ],
    { yaw: 38 },
  ),
  mob_child: hold({ p: [-0.52, 0.35, 0], c: [-0.04, 0.2, 0], h: [0.5, 0.04, 0.2], f: [-0.62, 0.06, 0.12], e: [0, 1, 0.5], k: [1, -0.4, 0], bend: [0, 0.07, 0] }),
  mob_cobra: hold({ p: [-0.05, 0.12, 0], c: [0.36, 0.38, 0], h: [0.4, 0.04, 0.26], f: [-0.91, 0.07, 0.1], e: [-1, 0, 0.4], k: [0, -1, 0], bend: [0.04, -0.07, 0] }),
  mob_chest: hold(
    { ...STAND, h: [-0.12, 1.55, 0.55], e: [0, -1, 0.3] },
    { props: [{ type: 'wall', x: -0.18 }], yaw: 66 },
  ),
  mob_hamstring: hold({
    p: [-0.16, 0.8, 0],
    c: [0.3, 1.02, 0],
    h: [0.34, 0.62, 0.14],
    f: [0.36, 0.08, 0.1],
    fl: [-0.14, 0.06, -0.12],
    e: [-1, 0, 0.3],
    k: [0, 1, 0],
    kl: [1, 0, 0],
  }),
  mob_quad: hold({ ...STAND, f: [-0.22, 0.78, 0.1], fl: [0, 0.06, -0.1], h: [-0.2, 0.78, 0.16], hl: [0.3, 1.1, -0.35], k: [0.2, -1, 0], kl: [1, 0, 0] }),
};
