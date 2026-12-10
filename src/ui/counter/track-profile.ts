/**
 * Connects the exercise figure with the camera tracker: the figure's movement, seen from where the
 * phone should stand, yields the numbers of each exercise (start and end of a repetition, posture).
 */
import type { ExerciseId } from '../../domain/exercises';
import type { Body, JointName, Pt } from '../../domain/exercise-track/body';
import { deriveProfile } from '../../domain/exercise-track/derive';
import type { CameraView, TrackProfile } from '../../domain/exercise-track/spec';
import { trackSpec } from '../../domain/exercise-track/specs';
import { poseAt, skeleton, type Skeleton, type Vec } from '../figure/engine';
import { MOTIONS, type Motion } from '../figure/poses';

const SAMPLES = 60;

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

/**
 * Where a point of the figure lands in the picture, in metres (y down). The side camera stands on the
 * figure's right and looks across the movement; the front camera looks the figure in the face.
 */
export function viewPoint(point: Vec, view: CameraView): { x: number; y: number; depth: number } {
  return view === 'side' ? { x: point[0], y: -point[1], depth: point[2] } : { x: -point[2], y: -point[1], depth: point[0] };
}

/** The figure's joints as the tracker sees them. The figure's right side faces the side camera. */
export function figureBody(s: Skeleton, view: CameraView): Body {
  const body = {} as Body;
  for (const name of Object.keys(SOURCE) as JointName[]) {
    const p = viewPoint(s[SOURCE[name]], view);
    // Any scale works for angles; 300 pixels per metre keeps the numbers readable.
    body[name] = { x: p.x * 300, y: p.y * 300, v: 1 } satisfies Pt;
  }
  return body;
}

/** One cycle of the movement, starting with the first key pose. */
export function figureFrames(motion: Motion, view: CameraView, samples = SAMPLES): Body[] {
  return Array.from({ length: samples }, (_, i) => figureBody(skeleton(poseAt(motion, (i / samples) * motion.ms)), view));
}

const cache = new Map<string, TrackProfile | undefined>();

/** The camera profile of an exercise, or undefined when the camera cannot judge it. */
export function trackProfile(id: string): TrackProfile | undefined {
  if (cache.has(id)) return cache.get(id);
  const spec = trackSpec(id);
  const motion = MOTIONS[id as ExerciseId];
  const profile = spec && motion ? deriveProfile(spec, figureFrames(motion, spec.view), 'R') : undefined;
  cache.set(id, profile);
  return profile;
}
