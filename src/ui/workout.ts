/** Turns the `w` parameter of the player into a concrete workout. */
import type { Derived } from '../domain/derived';
import { baseSession } from '../domain/plan';
import { pushWorkout, workoutFor, type Workout } from '../domain/workouts';
import { exercise } from '../domain/exercises';
import { hashString } from '../domain/util';
import type { DayPlanType, Profile, SessionPlanSnapshot } from '../domain/types';
import { dayType, player, pushKind, common } from '../i18n/de';
import { clock, plural } from '../i18n/format';
import { exerciseName } from '../i18n/exercises.de';
import { dyn } from '../i18n/dynamic.de';

export type WorkoutKey = 'push' | 'test' | 'core' | 'body' | 'hiit' | 'mobility';

export interface BuiltWorkout {
  title: string;
  workout: Workout;
  plan?: SessionPlanSnapshot;
}

export function buildWorkout(key: string, d: Derived, profile: Profile): BuiltWorkout | undefined {
  if (key === 'push' || key === 'test') {
    if (d.push.blocked) return undefined;
    let push = d.push;
    if (key === 'test' && push.kind !== 'test') {
      const base = baseSession(push.phase, 'test', d.max, profile.equipment);
      push = { ...push, kind: 'test', variant: base.variant, tempoDown: undefined, targets: base.targets, rests: [0], restSec: base.restSec, amrapLast: true, deload: false };
    }
    return {
      title: pushKind[push.kind].name,
      workout: pushWorkout(push),
      plan: {
        kind: push.kind,
        phase: push.phase,
        targets: push.targets,
        restSec: push.restSec,
        rests: push.rests,
        variant: push.variant,
        deload: push.deload,
        amrapLast: push.amrapLast,
      },
    };
  }
  const type = key as DayPlanType;
  const workout = workoutFor(type, {
    push: d.push,
    coreLevel: d.coreLevel,
    longestPlankSec: d.stats.longestPlankSec,
    equipment: profile.equipment,
    max: d.max,
    seed: hashString(d.today),
  });
  return workout ? { title: dayType[type].name, workout } : undefined;
}

/** "12 Wiederholungen", "45 s", with the side when needed. */
export function stepDetail(step: Workout['steps'][number]): string {
  const side = step.side ? ` ${step.side === 'left' ? player.left : player.right}` : '';
  const weight = step.load ? `, ${dyn.weight(step.load.count, step.load.kg)}` : '';
  if (step.seconds) return `${step.seconds >= 90 ? clock(step.seconds) : `${step.seconds}\u00a0${common.sec}`}${side}${weight}`;
  const ex = exercise(step.exerciseId);
  const perSide = ex?.perSide || step.load?.alternate ? ' je Seite' : '';
  return `${plural(step.reps ?? 0, 'Wiederholung', common.reps)}${step.amrap ? ' oder mehr' : ''}${perSide}${weight}`;
}

export const stepName = (step: Workout['steps'][number]) => exerciseName(step.exerciseId);
