/**
 * Simulation of the generic exercise tracker. The key poses of the exercise figure are turned into
 * 2D landmarks the way a phone at the recommended spot would see them (side or front), with noise,
 * flickering joints and missing frames, and run through the same tracker the camera screen uses.
 * Run: npm run simulate:exercises
 *
 * The figure is a drawing, not a recording of a person: this finds logic errors (wrong counts, a hold
 * clock that runs in bad form, counting while standing around). It does not measure how well the
 * form rating works on a real body in front of a real phone.
 */
import { EXERCISES, exercise, type ExerciseId } from '../src/domain/exercises';
import { ExerciseTracker, type TrackEvent } from '../src/domain/exercise-track/tracker';
import { TRACK_SPECS, practiceMode } from '../src/domain/exercise-track/specs';
import { noTrackerReason, trackSetup } from '../src/domain/exercise-track/setup';
import type { CameraView, HintKey } from '../src/domain/exercise-track/spec';
import { JOINT_INDEX, readMetric, type JointName } from '../src/domain/exercise-track/body';
import type { Landmark } from '../src/domain/pose-geometry';
import { PROGRAMS, PROGRAM_GOALS, PROGRAM_MINUTES, buildProgram } from '../src/domain/programs';
import { practiceDefaults } from '../src/domain/practice';
import { estimateSeconds } from '../src/domain/workouts';
import { poseAt, skeleton, type Skeleton } from '../src/ui/figure/engine';
import { MOTIONS, type Motion, type Pose, type V } from '../src/ui/figure/poses';
import { figureFrames, trackProfile, viewPoint } from '../src/ui/counter/track-profile';

const hasCameraMode = (id: string) => practiceMode(id) === 'camera' || practiceMode(id) === 'pushup';
let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- poses ---------- */

const lerp = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mirror = (a: V): V => [a[0], a[1], -a[2]];

/** Pose between two key poses (the same rule the figure uses, without easing). */
function blend(a: Pose, b: Pose, t: number): Pose {
  const opt = (x: V | undefined, y: V | undefined, fallback: V) => (x || y ? lerp(x ?? fallback, y ?? fallback, t) : undefined);
  return {
    p: lerp(a.p, b.p, t),
    c: lerp(a.c, b.c, t),
    h: lerp(a.h, b.h, t),
    hl: lerp(a.hl ?? mirror(a.h), b.hl ?? mirror(b.h), t),
    f: lerp(a.f, b.f, t),
    fl: lerp(a.fl ?? mirror(a.f), b.fl ?? mirror(b.f), t),
    e: opt(a.e, b.e, [-1, 0, 0.3]),
    el: a.el || b.el ? lerp(a.el ?? mirror(a.e ?? [-1, 0, 0.3]), b.el ?? mirror(b.e ?? [-1, 0, 0.3]), t) : undefined,
    k: opt(a.k, b.k, [1, 0, 0]),
    kl: a.kl || b.kl ? lerp(a.kl ?? mirror(a.k ?? [1, 0, 0]), b.kl ?? mirror(b.k ?? [1, 0, 0]), t) : undefined,
    bend: opt(a.bend, b.bend, [0, 0, 0]),
    hd: opt(a.hd, b.hd, [0, 0, 0]),
    side: opt(a.side, b.side, [0, 0, 1]),
    hipSide: opt(a.hipSide, b.hipSide, [0, 0, 1]),
  };
}

const alternating = (id: string) => TRACK_SPECS[id as ExerciseId]?.lead?.combine === 'diff';

/** Where the person waits before the first repetition. Alternating legs start with both legs alike. */
function neutral(id: string): Pose {
  const frames = MOTIONS[id as ExerciseId].frames;
  return alternating(id) ? blend(frames[0]!, frames[1]!, 0.5) : frames[0]!;
}

/** The same movement, but only `share` of the way between the key poses. */
function shortened(id: string, share: number): Motion {
  const motion = MOTIONS[id as ExerciseId];
  const start = neutral(id);
  return { ...motion, frames: motion.frames.map((f) => blend(start, f, share)) };
}

/** How far the lead measure of a movement gets, 1 = as far as the figure. */
function reach(id: string, motion: Motion): number {
  const profile = trackProfile(id)!;
  let most = 0;
  for (const body of figureFrames(motion, profile.view, 48)) {
    const v = readMetric(body, profile.lead!, 'R');
    if (v !== undefined) most = Math.max(most, profile.alternating ? Math.abs(v) / profile.peak : (v - profile.rest) / (profile.peak - profile.rest));
  }
  return most;
}

/** The movement cut short so that the lead measure only gets `target` of the way (joint angles do not grow evenly with the pose). */
function partial(id: string, target: number): Motion {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (reach(id, shortened(id, mid)) < target) lo = mid;
    else hi = mid;
  }
  return shortened(id, (lo + hi) / 2);
}

const STAND = MOTIONS.squat.frames[0]!;
const SUPINE = MOTIONS.glute_bridge.frames[0]!;
const PLANK = MOTIONS.plank.frames[0]!;
const shift = (pose: Pose, patch: Partial<Pose>): Pose => ({ ...pose, ...patch });
const moved = (v: V, dy: number): V => [v[0], v[1] + dy, v[2]];

/* ---------- camera ---------- */

const W = 640;
const H = 480;

interface Fit {
  scale: number;
  ox: number;
  oy: number;
}

/** Places the whole movement in the picture with some room around it. */
function fit(motions: Motion[], view: CameraView): Fit {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const motion of motions) {
    for (let i = 0; i < 24; i++) {
      const s = skeleton(poseAt(motion, (i / 24) * motion.ms));
      for (const joint of Object.values(s)) {
        const p = viewPoint(joint, view);
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
    }
  }
  const scale = Math.min((W * 0.8) / (maxX - minX || 1), (H * 0.8) / (maxY - minY || 1));
  return { scale, ox: W / 2 - ((minX + maxX) / 2) * scale, oy: H / 2 - ((minY + maxY) / 2) * scale };
}

interface Noise {
  px: number;
  /** Chance per joint and frame that it is reported as barely visible. */
  dip: number;
  /** Chance per frame that nobody is detected. */
  drop: number;
  /** Slow swaying of every joint in metres (restlessness). */
  sway?: number;
}

const CLEAN: Noise = { px: 0, dip: 0, drop: 0 };
const REAL: Noise = { px: 2.5, dip: 0.03, drop: 0.02 };

const SOURCE: Record<JointName, keyof Skeleton> = {
  nose: 'head',
  shoulderL: 'shoulderL',
  shoulderR: 'shoulderR',
  elbowL: 'elbowL',
  elbowR: 'elbowR',
  wristL: 'handL',
  wristR: 'handR',
  hipL: 'hipL',
  hipR: 'hipR',
  kneeL: 'kneeL',
  kneeR: 'kneeR',
  ankleL: 'footL',
  ankleR: 'footR',
};

function makeCamera(view: CameraView, placed: Fit, noise: Noise, seed: number) {
  const rand = rng(seed);
  const gauss = () => {
    let u = 0;
    for (let i = 0; i < 6; i++) u += rand();
    return (u - 3) / 0.7071;
  };
  const phases = Array.from({ length: 80 }, () => rand() * Math.PI * 2);
  return (pose: Pose | null, tSec: number): Landmark[] | undefined => {
    if (!pose || rand() < noise.drop) return undefined;
    const s = skeleton(pose);
    const lm: Landmark[] = [];
    const put = (index: number, world: readonly number[], far: boolean, swayIndex: number) => {
      const sway = noise.sway ?? 0;
      const moving: [number, number, number] = [
        world[0]! + sway * Math.sin(tSec * 4.1 + phases[swayIndex]!),
        world[1]! + sway * Math.sin(tSec * 5.3 + phases[swayIndex + 40]!),
        world[2]!,
      ];
      const p = viewPoint(moving, view);
      const jitter = noise.px * (far ? 1.6 : 1);
      const dipped = rand() < noise.dip;
      lm[index] = {
        x: (placed.ox + p.x * placed.scale + gauss() * jitter) / W,
        y: (placed.oy + p.y * placed.scale + gauss() * jitter) / H,
        visibility: dipped ? 0.12 : far ? 0.62 : 0.92,
      };
    };
    // The whole head and the small hand and foot points follow their joint, as the pose model reports them.
    for (let i = 0; i <= 10; i++) put(i, s.head, false, 0);
    let n = 1;
    for (const name of Object.keys(SOURCE) as JointName[]) {
      if (name === 'nose') continue;
      // From the side the left half of the body is the far one.
      put(JOINT_INDEX[name], s[SOURCE[name]], view === 'side' && name.endsWith('L'), n++);
    }
    for (const [from, to] of [[15, [17, 19, 21]], [16, [18, 20, 22]], [27, [29, 31]], [28, [30, 32]]] as [number, number[]][]) {
      for (const i of to) lm[i] = { ...lm[from]! };
    }
    return lm;
  };
}

/* ---------- running a set ---------- */

interface Segment {
  seconds: number;
  pose: (tSec: number) => Pose | null;
}

interface Run {
  tracker: ExerciseTracker;
  events: TrackEvent[];
  ready: boolean;
  hints: HintKey[];
}

function run(id: string, segments: Segment[], options: { noise?: Noise; seed?: number; fps?: number; fitWith?: Motion[]; idleEndMs?: number } = {}): Run {
  const profile = trackProfile(id)!;
  const motion = MOTIONS[id as ExerciseId];
  const camera = makeCamera(profile.view, fit(options.fitWith ?? [motion], profile.view), options.noise ?? CLEAN, options.seed ?? 3);
  const tracker = new ExerciseTracker(profile, { idleEndMs: options.idleEndMs ?? 0 });
  const events: TrackEvent[] = [];
  const fps = options.fps ?? 30;
  let t = 1000;
  let ready = false;
  segments.forEach((segment, index) => {
    // The first segment is the setup in front of the camera, counting starts with the second one.
    if (index === 1) tracker.begin(t);
    const frames = Math.round(segment.seconds * fps);
    for (let i = 0; i < frames; i++) {
      const tSec = i / fps;
      for (const event of tracker.update(t, camera(segment.pose(tSec), t / 1000), W, H)) {
        if (event.type === 'ready') ready = true;
        events.push(event);
      }
      t += 1000 / fps;
    }
  });
  const hints = events.flatMap((e) => (e.type === 'hint' ? [e.hint] : e.type === 'shallow' && e.hint ? [e.hint] : []));
  return { tracker, events, ready, hints };
}

const still = (pose: Pose, seconds: number): Segment => ({ seconds, pose: () => pose });
const cycles = (motion: Motion, count: number, speed = 1): Segment => ({
  seconds: (count * motion.ms) / 1000 / speed,
  pose: (tSec) => poseAt(motion, tSec * 1000 * speed),
});

/** Setup, a number of cycles, and a moment of rest at the end. */
function repSet(id: string, count: number, options: Parameters<typeof run>[2] & { speed?: number; motion?: Motion } = {}): Run {
  const motion = options.motion ?? MOTIONS[id as ExerciseId];
  const wait = neutral(id);
  return run(id, [still(wait, 2), cycles(motion, count, options.speed), still(wait, 1.4)], { ...options, fitWith: [MOTIONS[id as ExerciseId]] });
}

/* ---------- repetitions of every tracked exercise ---------- */

/** Repetitions the tracker should count per cycle of the figure. Written by hand, not derived. */
const PER_CYCLE: Partial<Record<ExerciseId, number>> = {
  mountain: 2,
  high_knees: 2,
  crunch_bicycle: 2,
  deadbug: 2,
  deadbug_weight: 2,
  lunge_walk: 2,
};
/** Their cycle starts with one leg already forward, so the last cycle ends with one more swing. */
const STARTS_ON_A_SWING: ExerciseId[] = ['mountain', 'high_knees', 'crunch_bicycle'];
const SPRINTS: ExerciseId[] = ['mountain', 'high_knees'];
/** The figure folds its arms past the shoulder instead of swinging them out, so half a jumping jack is not a clean half. */
const NO_CLEAN_HALF: ExerciseId[] = ['jumping_jack'];
const expected = (id: ExerciseId, cycleCount: number) => cycleCount * (PER_CYCLE[id] ?? 1) + (STARTS_ON_A_SWING.includes(id) ? 1 : 0);

/** The exercises the task names; the others are checked the same way. */
const REQUIRED: ExerciseId[] = ['plank', 'plank_side', 'squat', 'lunge', 'jumping_jack', 'burpee', 'crunch', 'glute_bridge', 'mountain', 'wall_sit', 'superman', 'legraise'];

console.log('--- Abdeckung ---');
check('alle geforderten Übungen haben einen Kamera-Tracker', REQUIRED.every((id) => !!trackProfile(id)), REQUIRED.filter((id) => !trackProfile(id)).join(', '));
check('jede Übung hat einen Modus', EXERCISES.every((ex) => ['pushup', 'camera', 'tap', 'timer'].includes(practiceMode(ex.id))));
const tracked = (Object.keys(TRACK_SPECS) as ExerciseId[]).filter((id) => exercise(id));
const repIds = tracked.filter((id) => TRACK_SPECS[id]!.kind === 'reps');
const holdIds = tracked.filter((id) => TRACK_SPECS[id]!.kind === 'hold');
console.log(`Kamera: ${tracked.length} Übungen (${repIds.length} zählen, ${holdIds.length} halten), Tippen: ${EXERCISES.filter((e) => practiceMode(e.id) === 'tap').map((e) => e.id).join(', ')}`);
check(
  'jede Zähl-Übung hat genug Weg zwischen Start und Ende',
  repIds.every((id) => {
    const p = trackProfile(id)!;
    const range = Math.abs(p.peak - p.rest);
    // Ratios (line, span) swing over a few tenths to a few units, angles over tens of degrees.
    return p.lead!.metric === 'line' ? range > 0.15 : p.lead!.metric === 'span' ? range > 0.5 : range > 25;
  }),
  repIds.filter((id) => Math.abs(trackProfile(id)!.peak - trackProfile(id)!.rest) <= 25 && trackProfile(id)!.lead!.metric !== 'line' && trackProfile(id)!.lead!.metric !== 'span').join(', '),
);

check('jede Kamera-Übung hat einen Handy-Aufbau mit der Sicht aus der Vorgabe', tracked.every((id) => trackSetup(id)?.view === TRACK_SPECS[id]!.view), tracked.filter((id) => trackSetup(id)?.view !== TRACK_SPECS[id]!.view).join(', '));
const noCam = EXERCISES.filter((e) => practiceMode(e.id) === 'tap' || practiceMode(e.id) === 'timer');
check('jede Übung ohne Kamera nennt den Grund', noCam.every((e) => !!noTrackerReason(e.id)), noCam.filter((e) => !noTrackerReason(e.id)).map((e) => e.id).join(', '));
check('Übungen mit Kamera nennen keinen Grund', EXERCISES.filter((e) => hasCameraMode(e.id)).every((e) => !noTrackerReason(e.id)));
check('Bodenübungen stellen das Handy auf den Boden, stehende auf Brusthöhe', trackSetup('plank')?.spot === 'floor' && trackSetup('flutter_kicks')?.spot === 'floor' && trackSetup('squat')?.spot === 'chest' && trackSetup('dead_hang')?.spot === 'chest');

console.log('\n--- Wiederholungen: sauber, mit Rauschen, schnell, langsam ---');
for (const id of repIds) {
  const want = expected(id, 8);
  const clean = repSet(id, 8);
  const real = [1, 2, 3, 4, 5].map((seed) => repSet(id, 8, { noise: REAL, seed }).tracker.count);
  const fast = repSet(id, 8, { noise: REAL, speed: 1.4, seed: 11 }).tracker.count;
  const slow = repSet(id, 8, { noise: REAL, speed: 0.6, seed: 12 }).tracker.count;
  const lowFps = repSet(id, 8, { noise: REAL, fps: 14, seed: 13 }).tracker.count;
  // Sprinting legs at 14 pictures per second with flickering joints: a swing can fall between two pictures.
  const slack = SPRINTS.includes(id) ? 2 : 0;
  const near = (count: number, by: number) => count <= want && count >= want - by;
  const ok = clean.tracker.count === want && real.every((c) => near(c, slack ? 1 : 0)) && near(fast, slack) && slow === want && near(lowFps, slack);
  check(
    `${id.padEnd(20)} ${want} erwartet${slack ? ' (bis 2 weniger bei Tempo)' : ''}`,
    ok && clean.ready,
    `sauber ${clean.tracker.count}, Rauschen ${real.join('/')}, schnell ${fast}, langsam ${slow}, 14 fps ${lowFps}, bereit ${clean.ready}, Güte ${clean.tracker.summary().quality}`,
  );
}

console.log('\n--- Keine Zählung: Stand, Unruhe, falsche Lage, halbe Bewegung ---');
for (const id of repIds) {
  const wait = neutral(id);
  const quiet = run(id, [still(wait, 2), still(wait, 12)], { noise: REAL }).tracker.count;
  const restless = run(id, [still(wait, 2), still(wait, 12)], { noise: { ...REAL, px: 4, sway: 0.025 }, seed: 5 }).tracker.count;
  // Someone standing in front of a floor exercise, or lying in front of a standing one.
  const upright = (trackProfile(id)!.posture[0] ?? 0) > 20;
  const other = upright ? SUPINE : STAND;
  const wrongMotion = upright ? MOTIONS.glute_bridge : MOTIONS.squat;
  const wrong = trackProfile(id)!.posture[0] === 0 && trackProfile(id)!.posture[1] === 90
    ? 0
    : run(id, [still(other, 2), cycles(wrongMotion, 6)], { noise: REAL, fitWith: [wrongMotion] }).tracker.count;
  const half = repSet(id, 6, { noise: REAL, motion: partial(id, 0.5), seed: 9 });
  const third = repSet(id, 6, { noise: REAL, motion: partial(id, 0.3), seed: 10 });
  check(
    `${id.padEnd(20)} bleibt bei 0`,
    quiet === 0 && restless === 0 && wrong === 0 && half.tracker.count === 0 && third.tracker.count === 0 && (half.tracker.shallow >= 3 || NO_CLEAN_HALF.includes(id)) && third.tracker.shallow <= 1,
    `Stand ${quiet}, Unruhe ${restless}, falsche Lage ${wrong}, halbe Bewegung ${half.tracker.count} (zu flach gemeldet: ${half.tracker.shallow}), ein Drittel ${third.tracker.count} (zu flach gemeldet: ${third.tracker.shallow})`,
  );
}

console.log('\n--- Hinweise bei halber Bewegung und schlechter Form ---');
for (const [id, hint] of [['squat', 'deeper'], ['lunge', 'deeper'], ['jumping_jack', 'armsUp'], ['glute_bridge', 'pressUp'], ['legraise', 'legsUp'], ['crunch', 'higher'], ['superman', 'higher'], ['burpee', 'allDown'], ['mountain', 'kneeHigher']] as [ExerciseId, HintKey][]) {
  const r = repSet(id, 6, { noise: REAL, motion: partial(id, 0.5), seed: 4 });
  check(`${id.padEnd(20)} halbe Bewegung -> "${hint}"`, r.tracker.count === 0 && r.hints.includes(hint), `gezählt ${r.tracker.count}, zu flach ${r.tracker.shallow}, Hinweise ${r.hints.join(',') || '-'}`);
}
{
  // Squat with the chest folded onto the thighs.
  const base = MOTIONS.squat;
  const folded: Motion = { ...base, frames: [base.frames[0]!, shift(base.frames[1]!, { c: [0.2, 0.72, 0] })] };
  const r = repSet('squat', 6, { noise: REAL, motion: folded });
  check('squat                vornüber gebeugt -> "chestUp"', r.hints.includes('chestUp') && r.tracker.summary().quality < 80, `Hinweise ${r.hints.join(',') || '-'}, gezählt ${r.tracker.count}, Güte ${r.tracker.summary().quality}`);
  const good = repSet('squat', 6, { noise: REAL });
  check('squat                sauber -> kein Hinweis', good.hints.length === 0 && good.tracker.summary().quality >= 80, `Hinweise ${good.hints.join(',') || '-'}, Güte ${good.tracker.summary().quality}`);
  // Mountain climbers with the hips far up in the air.
  const m = MOTIONS.mountain;
  const piked: Motion = { ...m, frames: m.frames.map((f) => shift(f, { p: moved(f.p, 0.32) })) };
  const r2 = run('mountain', [still(neutral('mountain'), 2), cycles(piked, 8), still(neutral('mountain'), 1)], { noise: REAL, fitWith: [piked] });
  check('mountain             Hüfte weit oben -> "hipDown"', r2.hints.includes('hipDown'), `Hinweise ${r2.hints.join(',') || '-'}`);
}

/* ---------- holding ---------- */

console.log('\n--- Halten: die Uhr läuft nur bei guter Form ---');
const breathing = (id: string, seconds: number): Segment => cycles(MOTIONS[id as ExerciseId], (seconds * 1000) / MOTIONS[id as ExerciseId].ms);
const seconds = (r: Run) => r.tracker.holdMs / 1000;

for (const id of holdIds) {
  const pose = MOTIONS[id].frames[0]!;
  const clean = run(id, [still(pose, 1.5), breathing(id, 20)]);
  const real = [1, 2, 3].map((seed) => seconds(run(id, [still(pose, 1.5), breathing(id, 20)], { noise: REAL, seed })));
  const lying = id === 'wall_sit' ? STAND : id === 'hollow_hold' ? SUPINE : shift(PLANK, { p: [-0.02, 0.1, 0], c: [0.47, 0.12, 0], h: [0.6, 0.04, 0.3], e: [0, 0, 1] });
  const wrong = seconds(run(id, [still(lying, 1.5), still(lying, 12)], { noise: REAL, fitWith: [MOTIONS[id]] }));
  const standing = id === 'wall_sit' ? 0 : seconds(run(id, [still(STAND, 1.5), still(STAND, 12)], { noise: REAL, fitWith: [MOTIONS.squat] }));
  check(
    `${id.padEnd(20)} 20 s gute Form`,
    Math.abs(seconds(clean) - 20) < 0.8 && real.every((s) => Math.abs(s - 20) < 1.2) && wrong < 0.5 && standing < 0.5,
    `sauber ${seconds(clean).toFixed(1)} s, Rauschen ${real.map((s) => s.toFixed(1)).join('/')} s, falsche Lage ${wrong.toFixed(1)} s, im Stand ${standing.toFixed(1)} s`,
  );
}

/** Good form, then a mistake for six seconds, then good form again. */
function holdWithMistake(id: ExerciseId, mistake: Pose, hint: HintKey, label: string) {
  const pose = MOTIONS[id].frames[0]!;
  const r = run(id, [still(pose, 1.5), still(pose, 8), still(mistake, 6), still(pose, 8)], { noise: REAL, seed: 6, fitWith: [MOTIONS[id], { ms: 1000, frames: [mistake] }] });
  const paused = r.events.some((e) => e.type === 'holdOff');
  const resumed = r.events.filter((e) => e.type === 'holdOn').length >= 2;
  check(
    `${id.padEnd(20)} ${label} -> "${hint}"`,
    Math.abs(seconds(r) - 16) < 1.6 && r.hints.includes(hint) && paused && resumed && r.tracker.bestStreakMs < 9500,
    `Zeit ${seconds(r).toFixed(1)} s von 22 s (erwartet etwa 16), Hinweise ${r.hints.join(',') || '-'}, längste Strecke ${(r.tracker.bestStreakMs / 1000).toFixed(1)} s`,
  );
}

holdWithMistake('plank', shift(PLANK, { p: moved(PLANK.p, -0.13) }), 'hipUp', 'Hüfte hängt durch');
holdWithMistake('plank', shift(PLANK, { p: moved(PLANK.p, 0.24) }), 'hipDown', 'Hüfte zu hoch');
holdWithMistake('plank', shift(PLANK, { f: [-0.52, 0.34, 0.1], k: [0.1, -1, 0], p: moved(PLANK.p, -0.02) }), 'legsLong', 'Knie hängen durch');
holdWithMistake('plank', shift(PLANK, { h: [1.0, 0.04, 0.19] }), 'elbowsUnder', 'Ellbogen weit vorn');
{
  const knee = MOTIONS.plank_knee.frames[0]!;
  holdWithMistake('plank_knee', shift(knee, { p: moved(knee.p, 0.22) }), 'hipDown', 'Hüfte zu hoch');
  const side = MOTIONS.plank_side.frames[0]!;
  holdWithMistake('plank_side', shift(side, { p: moved(side.p, -0.16) }), 'hipUp', 'Hüfte sackt ab');
  const wall = MOTIONS.wall_sit.frames[0]!;
  holdWithMistake('wall_sit', shift(wall, { p: moved(wall.p, 0.2), c: moved(wall.c, 0.2) }), 'lower', 'zu hoch');
  holdWithMistake('wall_sit', shift(wall, { c: [0.1, 0.96, 0] }), 'backWall', 'Rücken weg von der Wand');
  const hollow = MOTIONS.hollow_hold.frames[0]!;
  holdWithMistake('hollow_hold', shift(SUPINE, { h: hollow.h }), 'liftMore', 'flach abgelegt');
  // Hanging with the arms pulled up halfway is no dead hang; legs lowered to the floor are no flutter kicks.
  holdWithMistake('dead_hang', MOTIONS.pullup.frames[1]!, 'extend', 'Arme angezogen');
  holdWithMistake('flutter_kicks', MOTIONS.legraise.frames[0]!, 'legsUp', 'Beine am Boden');
}
{
  // A slight sag only turns the light amber: the clock keeps running.
  const slight = shift(PLANK, { p: moved(PLANK.p, -0.055) });
  const r = run('plank', [still(PLANK, 1.5), still(slight, 12)], { noise: REAL });
  check('plank                leichter Durchhang zählt weiter', seconds(r) > 10.5, `Zeit ${seconds(r).toFixed(1)} s von 12 s, Ampel ${r.tracker.light}`);
  // Out of the picture for three seconds: the clock waits.
  const gone = run('plank', [still(PLANK, 1.5), still(PLANK, 6), { seconds: 3, pose: () => null }, still(PLANK, 6)], { noise: REAL });
  check('plank                3 s aus dem Bild: Uhr wartet', Math.abs(seconds(gone) - 12) < 1.3 && gone.events.some((e) => e.type === 'lost') && gone.events.some((e) => e.type === 'found'), `Zeit ${seconds(gone).toFixed(1)} s von 15 s`);
  // Getting up afterwards ends the set by itself.
  const up = run('plank', [still(PLANK, 1.5), still(PLANK, 8), still(STAND, 9)], { noise: REAL, idleEndMs: 6000, fitWith: [MOTIONS.plank, MOTIONS.squat] });
  check('plank                aufstehen beendet den Satz', up.events.some((e) => e.type === 'setEnd') && Math.abs(seconds(up) - 8) < 1, `Zeit ${seconds(up).toFixed(1)} s`);
  const idle = run('squat', [still(STAND, 2), cycles(MOTIONS.squat, 5), still(STAND, 9)], { noise: REAL, idleEndMs: 7000 });
  check('squat                7 s Ruhe beendet den Satz', idle.events.some((e) => e.type === 'setEnd') && idle.tracker.count === 5, `gezählt ${idle.tracker.count}`);
  const manual = repSet('squat', 3);
  manual.tracker.addManual(99_000);
  const afterAdd = manual.tracker.count;
  manual.tracker.removeLast();
  manual.tracker.removeLast();
  check('squat                +1 und -1 von Hand', afterAdd === 4 && manual.tracker.count === 2);
}

/* ---------- defaults and programs ---------- */

console.log('\n--- Vorgaben je Übung und Level ---');
{
  const bad: string[] = [];
  for (const ex of EXERCISES) {
    const levels = ([1, 2, 3] as const).map((level) => practiceDefaults(ex.id, level));
    const amounts = levels.map((d) => d.amount);
    const sane = levels.every((d) => d.sets >= 1 && d.sets <= 5 && d.amount > 0 && d.rest >= 10 && d.rest <= 120 && d.measure === ex.measure);
    if (!sane || amounts[0]! > amounts[1]! || amounts[1]! > amounts[2]!) bad.push(`${ex.id} ${amounts.join('/')}`);
  }
  check('jede Übung hat sinnvolle Vorgaben, die mit dem Level steigen', bad.length === 0, bad.join(', '));
  const plank = ([1, 2, 3] as const).map((l) => practiceDefaults('plank', l, { longestPlankSec: 80 }).amount);
  check('Plank-Vorgabe richtet sich nach der Bestzeit', plank.every((s) => s >= 45 && s <= 180), plank.join('/'));
}

console.log('\n--- Programme ---');
{
  const none = PROGRAMS.filter((p) => p.equipment.length === 0);
  check('mindestens 40 Programme', PROGRAMS.length >= 40, String(PROGRAMS.length));
  const cells: string[] = [];
  for (const goal of PROGRAM_GOALS) for (const level of [1, 2, 3] as const) if (PROGRAMS.filter((p) => p.goal === goal && p.level === level).length < 2) cells.push(`${goal}/${level}`);
  check('jedes Ziel hat für jedes Level mindestens zwei Programme', cells.length === 0, cells.join(', '));
  check('jede Dauer kommt bei jedem Level vor', PROGRAM_MINUTES.every((m) => ([1, 2, 3] as const).every((l) => PROGRAMS.some((p) => p.minutes === m && p.level === l)) || m === 30), PROGRAM_MINUTES.map((m) => `${m}: ${PROGRAMS.filter((p) => p.minutes === m).length}`).join(', '));
  check('Programm-Ids sind eindeutig', new Set(PROGRAMS.map((p) => p.id)).size === PROGRAMS.length);
  const off: string[] = [];
  const broken: string[] = [];
  for (const p of PROGRAMS) {
    const workout = buildProgram(p.id)!;
    const minutes = estimateSeconds(workout.steps) / 60;
    if (Math.abs(minutes - p.minutes) > Math.max(1, p.minutes * 0.18)) off.push(`${p.id} ${minutes.toFixed(1)} statt ${p.minutes}`);
    for (const step of workout.steps) {
      const ex = exercise(step.exerciseId);
      if (!ex || (!step.reps && !step.seconds) || (ex.needs ?? []).some((n) => !p.equipment.includes(n))) broken.push(`${p.id}:${step.exerciseId}`);
    }
    if (workout.steps[workout.steps.length - 1]?.restAfter !== 0) broken.push(`${p.id}: Pause am Ende`);
  }
  check('die geschätzte Dauer passt zur angegebenen', off.length === 0, off.join(', '));
  check('alle Schritte sind gültig und brauchen nur die genannten Geräte', broken.length === 0, broken.slice(0, 8).join(', '));
  check('die meisten Programme gehen ohne Geräte', none.length >= PROGRAMS.length * 0.8, `${none.length} von ${PROGRAMS.length}`);
  const withCamera = PROGRAMS.filter((p) => buildProgram(p.id)!.steps.some((s) => practiceMode(s.exerciseId) === 'camera' || practiceMode(s.exerciseId) === 'pushup')).length;
  check('fast jedes Programm enthält Kamera-Übungen', withCamera >= PROGRAMS.length * 0.8, `${withCamera} von ${PROGRAMS.length}`);
  const harder = PROGRAM_GOALS.every((goal) => {
    const load = (level: number) => {
      const list = PROGRAMS.filter((p) => p.goal === goal && p.level === level);
      return list.reduce((a, p) => a + buildProgram(p.id)!.steps.reduce((s, x) => s + (exercise(x.exerciseId)?.met ?? 0) * (x.seconds ?? (x.reps ?? 0) * 3), 0) / p.minutes, 0) / (list.length || 1);
    };
    return goal === 'mobility' || load(3) > load(1);
  });
  check('Fortgeschritten ist pro Minute anstrengender als Anfänger', harder);
}

console.log(failed ? `\n${failed} Prüfung(en) fehlgeschlagen` : '\nAlle Prüfungen bestanden');
if (failed) process.exit(1);
