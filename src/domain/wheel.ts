/** The "lucky plate": eight small bonus tasks, sized to the current maximum. */
import type { ExerciseId } from './exercises';
import type { WristPain } from './types';
import { clamp } from './util';

export interface WheelTask {
  exerciseId: ExerciseId;
  reps?: number;
  seconds?: number;
}

export function wheelTasks(max: number, wrist: WristPain): WheelTask[] {
  const push = (share: number, top: number) => clamp(Math.round(max * share), 3, top);
  // Painful wrists: nothing that puts weight on the hands.
  const joint = wrist === 'joint';
  return [
    joint ? { exerciseId: 'glute_bridge', reps: 20 } : { exerciseId: max < 5 ? 'pushup_knee' : 'pushup_std', reps: push(0.4, 25) },
    { exerciseId: 'plank', seconds: 30 },
    { exerciseId: 'squat', reps: 20 },
    joint ? { exerciseId: 'high_knees', seconds: 30 } : { exerciseId: 'mountain', seconds: 20 },
    { exerciseId: 'crunch', reps: 15 },
    joint ? { exerciseId: 'superman', reps: 12 } : { exerciseId: max < 12 ? 'pushup_incline' : 'pushup_wide', reps: push(0.3, 20) },
    { exerciseId: 'lunge', reps: 10 },
    { exerciseId: 'hollow_hold', seconds: 20 },
  ];
}

/** New rotation in degrees so that segment `index` of `count` stops under the pointer at the top. */
export function wheelAngle(previous: number, index: number, count: number, turns = 5): number {
  const size = 360 / count;
  const centre = index * size + size / 2;
  const delta = (((-centre - previous) % 360) + 360) % 360;
  return previous + turns * 360 + delta;
}
