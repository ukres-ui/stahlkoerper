/**
 * Where the phone should stand for each exercise, and why some exercises have no camera tracker at all.
 * The side or front view comes from the track spec; this adds the height of the phone and a note on
 * equipment. German sentences live in i18n/coach.de.ts.
 */
import { exercise } from '../exercises';
import type { CameraView } from './spec';
import { practiceMode, trackSpec } from './specs';

export type PhoneSpot = 'floor' | 'chest';
export type SetupNote = 'bar' | 'weights' | 'band' | 'wall';

export interface TrackSetup {
  view: CameraView;
  /** On the floor (leaning on something) for lying and low exercises, otherwise about chest high. */
  spot: PhoneSpot;
  note?: SetupNote;
}

/** Lying, kneeling, sitting low or propped on the floor: the phone leans on the floor. */
const LOW = new Set([
  'plank',
  'plank_knee',
  'plank_reach',
  'plank_side',
  'hollow_hold',
  'crunch',
  'crunch_reverse',
  'crunch_bicycle',
  'situp',
  'situp_weighted',
  'vup',
  'legraise',
  'legraise_bent',
  'deadbug',
  'deadbug_weight',
  'flutter_kicks',
  'mountain',
  'superman',
  'back_extension',
  'glute_bridge',
  'bridge_single',
  'db_floor_press',
  'ab_wheel',
  'row_inverted',
  'dip_chair',
]);

const BAR = new Set(['pullup', 'pullup_wide', 'chinup', 'pullup_negative', 'dead_hang', 'hanging_kneeraise', 'hanging_legraise', 'dip_bar']);

function noteFor(id: string): SetupNote | undefined {
  if (BAR.has(id)) return 'bar';
  if (id.startsWith('db_') || id.startsWith('kb_') || id === 'situp_weighted') return 'weights';
  if (id.startsWith('band_') || id === 'towel_row') return 'band';
  if (id === 'wall_sit') return 'wall';
  return undefined;
}

/** How to set up the phone for a camera exercise (the push-up counter has its own set-up screen). */
export function trackSetup(id: string): TrackSetup | undefined {
  const spec = trackSpec(id);
  if (!spec) return undefined;
  return { view: spec.view, spot: LOW.has(id) ? 'floor' : 'chest', note: noteFor(id) };
}

/** Why the camera cannot count this exercise. */
export type NoTrackerReason = 'rotation' | 'tiny' | 'sideways' | 'cardio' | 'equipment' | 'stretch';

const REASONS: Record<string, NoTrackerReason> = {
  twist_russian: 'rotation',
  db_russian_twist: 'rotation',
  heel_touch: 'rotation',
  calf_raise: 'tiny',
  db_calf_raise: 'tiny',
  db_shrug: 'tiny',
  skater: 'sideways',
  run_easy: 'cardio',
  run_tempo: 'cardio',
  run_interval: 'cardio',
  walk_brisk: 'cardio',
  rope: 'equipment',
  bike: 'equipment',
  rower: 'equipment',
};

/** The reason for an exercise done by tapping or with the clock, undefined when the camera works. */
export function noTrackerReason(id: string): NoTrackerReason | undefined {
  const mode = practiceMode(id);
  if (mode === 'camera' || mode === 'pushup') return undefined;
  if (REASONS[id]) return REASONS[id];
  return exercise(id)?.family === 'mobility' ? 'stretch' : undefined;
}
