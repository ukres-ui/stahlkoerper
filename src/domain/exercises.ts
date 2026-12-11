import type { Equipment } from './types';

export type Muscle =
  | 'chest'
  | 'triceps'
  | 'shoulders'
  | 'biceps'
  | 'back'
  | 'lowerback'
  | 'abs'
  | 'obliques'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves'
  | 'hipflexors'
  | 'cardio';

export const MUSCLES: readonly Muscle[] = [
  'chest',
  'shoulders',
  'triceps',
  'biceps',
  'back',
  'lowerback',
  'abs',
  'obliques',
  'hipflexors',
  'glutes',
  'quads',
  'hamstrings',
  'calves',
  'cardio',
];

export type ExerciseFamily = 'push' | 'core' | 'legs' | 'pull' | 'arms' | 'cardio' | 'mobility';

export interface Exercise {
  id: ExerciseId;
  family: ExerciseFamily;
  measure: 'reps' | 'seconds';
  muscles: Muscle[];
  /** Rough MET value (appendix A; added exercises are estimates, see docs/plan-engine.md). */
  met: number;
  /** All of these are needed. */
  needs?: Equipment[];
  easier?: ExerciseId;
  harder?: ExerciseId[];
  /** Counted per side. */
  perSide?: boolean;
}

export type ExerciseId =
  | 'pushup_wall'
  | 'pushup_incline'
  | 'pushup_knee'
  | 'pushup_std'
  | 'pushup_wide'
  | 'pushup_diamond'
  | 'pushup_decline'
  | 'pushup_archer'
  | 'pushup_pseudo'
  | 'dip_chair'
  | 'dip_bar'
  | 'plank'
  | 'plank_knee'
  | 'plank_reach'
  | 'plank_side'
  | 'crunch'
  | 'crunch_bicycle'
  | 'legraise'
  | 'legraise_bent'
  | 'hanging_kneeraise'
  | 'hanging_legraise'
  | 'mountain'
  | 'deadbug'
  | 'deadbug_weight'
  | 'hollow_hold'
  | 'twist_russian'
  | 'ab_wheel'
  | 'situp'
  | 'situp_weighted'
  | 'crunch_reverse'
  | 'vup'
  | 'flutter_kicks'
  | 'heel_touch'
  | 'db_russian_twist'
  | 'squat'
  | 'squat_box'
  | 'squat_jump'
  | 'squat_pistol_assist'
  | 'lunge'
  | 'lunge_walk'
  | 'glute_bridge'
  | 'bridge_single'
  | 'db_goblet_squat'
  | 'db_lunge'
  | 'db_rdl'
  | 'db_split_squat'
  | 'calf_raise'
  | 'db_calf_raise'
  | 'kb_swing'
  | 'wall_sit'
  | 'pullup'
  | 'row_inverted'
  | 'pullup_wide'
  | 'superman'
  | 'towel_row'
  | 'db_row'
  | 'band_row'
  | 'band_pullapart'
  | 'db_floor_press'
  | 'db_shoulder_press'
  | 'db_curl'
  | 'db_hammer_curl'
  | 'db_concentration_curl'
  | 'db_triceps_extension'
  | 'db_lateral_raise'
  | 'db_front_raise'
  | 'db_rear_fly'
  | 'db_shrug'
  | 'chinup'
  | 'pullup_negative'
  | 'dead_hang'
  | 'back_extension'
  | 'burpee'
  | 'jumping_jack'
  | 'high_knees'
  | 'skater'
  | 'run_easy'
  | 'run_tempo'
  | 'run_interval'
  | 'walk_brisk'
  | 'rope'
  | 'bike'
  | 'rower'
  | 'mob_arm_circles'
  | 'mob_wrists'
  | 'mob_catcow'
  | 'mob_hip_circles'
  | 'mob_lunge_rotation'
  | 'mob_child'
  | 'mob_cobra'
  | 'mob_chest'
  | 'mob_hamstring'
  | 'mob_quad';

type Entry = Omit<Exercise, 'id'>;

const e = (family: ExerciseFamily, measure: Exercise['measure'], met: number, muscles: Muscle[], extra: Partial<Entry> = {}): Entry => ({
  family,
  measure,
  met,
  muscles,
  ...extra,
});

/** Ids never change, even when a name changes (appendix A). */
const CATALOG: Record<ExerciseId, Entry> = {
  pushup_wall: e('push', 'reps', 3.0, ['chest', 'shoulders'], { harder: ['pushup_incline'] }),
  pushup_incline: e('push', 'reps', 3.5, ['chest', 'triceps'], { easier: 'pushup_wall', harder: ['pushup_knee'] }),
  pushup_knee: e('push', 'reps', 3.8, ['chest', 'triceps'], { easier: 'pushup_incline', harder: ['pushup_std'] }),
  pushup_std: e('push', 'reps', 8.0, ['chest', 'triceps', 'shoulders', 'abs'], { easier: 'pushup_knee', harder: ['pushup_wide', 'pushup_diamond'] }),
  pushup_wide: e('push', 'reps', 8.0, ['chest'], { easier: 'pushup_std', harder: ['pushup_decline'] }),
  pushup_diamond: e('push', 'reps', 8.0, ['triceps', 'chest'], { easier: 'pushup_std', harder: ['pushup_archer'] }),
  pushup_decline: e('push', 'reps', 8.5, ['chest', 'shoulders'], { easier: 'pushup_std', harder: ['pushup_archer'], needs: ['chair'] }),
  pushup_archer: e('push', 'reps', 9.0, ['chest', 'abs'], { easier: 'pushup_decline', harder: ['pushup_pseudo'], perSide: true }),
  pushup_pseudo: e('push', 'reps', 9.0, ['shoulders', 'chest', 'abs'], { easier: 'pushup_archer' }),
  dip_chair: e('push', 'reps', 4.0, ['triceps', 'shoulders'], { harder: ['dip_bar'], needs: ['chair'] }),
  dip_bar: e('push', 'reps', 8.0, ['triceps', 'chest'], { easier: 'dip_chair', needs: ['dip_bar'] }),

  plank: e('core', 'seconds', 3.3, ['abs', 'shoulders'], { easier: 'plank_knee', harder: ['plank_reach'] }),
  plank_knee: e('core', 'seconds', 2.8, ['abs'], { harder: ['plank'] }),
  plank_reach: e('core', 'seconds', 4.0, ['abs', 'shoulders'], { easier: 'plank', harder: ['plank_side'] }),
  plank_side: e('core', 'seconds', 3.5, ['obliques'], { easier: 'plank', perSide: true }),
  crunch: e('core', 'reps', 3.8, ['abs'], { harder: ['crunch_bicycle', 'situp'] }),
  crunch_bicycle: e('core', 'reps', 4.5, ['obliques', 'abs'], { easier: 'crunch', harder: ['legraise'] }),
  legraise: e('core', 'reps', 4.0, ['abs', 'hipflexors'], { easier: 'legraise_bent', harder: ['hanging_kneeraise'] }),
  legraise_bent: e('core', 'reps', 3.5, ['abs'], { harder: ['legraise'] }),
  hanging_kneeraise: e('core', 'reps', 5.0, ['abs', 'hipflexors'], { easier: 'legraise', harder: ['hanging_legraise'], needs: ['pullup_bar'] }),
  hanging_legraise: e('core', 'reps', 5.5, ['abs', 'hipflexors'], { easier: 'hanging_kneeraise', needs: ['pullup_bar'] }),
  mountain: e('core', 'seconds', 8.0, ['abs', 'cardio'], { easier: 'plank', harder: ['burpee'] }),
  deadbug: e('core', 'reps', 3.0, ['abs'], { harder: ['deadbug_weight'] }),
  deadbug_weight: e('core', 'reps', 3.5, ['abs'], { easier: 'deadbug', needs: ['dumbbells'] }),
  hollow_hold: e('core', 'seconds', 3.8, ['abs'], { easier: 'deadbug' }),
  twist_russian: e('core', 'reps', 4.0, ['obliques'], { easier: 'crunch' }),
  ab_wheel: e('core', 'reps', 5.0, ['abs', 'back'], { easier: 'plank', needs: ['ab_wheel'] }),
  situp: e('core', 'reps', 3.8, ['abs', 'hipflexors'], { easier: 'crunch', harder: ['situp_weighted', 'vup'] }),
  situp_weighted: e('core', 'reps', 5.0, ['abs', 'hipflexors'], { easier: 'situp', needs: ['dumbbells'] }),
  crunch_reverse: e('core', 'reps', 3.5, ['abs'], { easier: 'crunch', harder: ['legraise'] }),
  vup: e('core', 'reps', 5.5, ['abs', 'hipflexors'], { easier: 'situp' }),
  flutter_kicks: e('core', 'seconds', 4.0, ['abs', 'hipflexors'], { easier: 'legraise_bent' }),
  heel_touch: e('core', 'reps', 3.0, ['obliques', 'abs'], { easier: 'crunch', harder: ['crunch_bicycle'] }),
  db_russian_twist: e('core', 'reps', 4.5, ['obliques', 'abs'], { easier: 'twist_russian', needs: ['dumbbells'] }),

  squat: e('legs', 'reps', 5.0, ['quads', 'glutes'], { easier: 'squat_box', harder: ['squat_jump', 'squat_pistol_assist'] }),
  squat_box: e('legs', 'reps', 4.5, ['quads', 'glutes'], { harder: ['squat'], needs: ['chair'] }),
  squat_jump: e('legs', 'reps', 8.0, ['quads', 'calves', 'cardio'], { easier: 'squat' }),
  squat_pistol_assist: e('legs', 'reps', 5.5, ['quads', 'glutes'], { easier: 'squat', perSide: true }),
  lunge: e('legs', 'reps', 4.0, ['quads', 'glutes'], { easier: 'squat', harder: ['lunge_walk'], perSide: true }),
  lunge_walk: e('legs', 'reps', 5.0, ['quads', 'glutes'], { easier: 'lunge', perSide: true }),
  glute_bridge: e('legs', 'reps', 3.5, ['glutes', 'hamstrings'], { harder: ['bridge_single'] }),
  bridge_single: e('legs', 'reps', 4.0, ['glutes', 'hamstrings'], { easier: 'glute_bridge', perSide: true }),
  db_goblet_squat: e('legs', 'reps', 5.5, ['quads', 'glutes'], { easier: 'squat', needs: ['dumbbells'] }),
  db_lunge: e('legs', 'reps', 5.5, ['quads', 'glutes'], { easier: 'lunge', needs: ['dumbbells'], perSide: true }),
  kb_swing: e('legs', 'reps', 8.0, ['glutes', 'hamstrings', 'cardio'], { needs: ['kettlebell'] }),
  wall_sit: e('legs', 'seconds', 3.5, ['quads', 'glutes'], { easier: 'squat_box', harder: ['squat_jump'] }),
  db_rdl: e('legs', 'reps', 5.0, ['hamstrings', 'glutes', 'lowerback'], { easier: 'glute_bridge', needs: ['dumbbells'] }),
  db_split_squat: e('legs', 'reps', 5.5, ['quads', 'glutes'], { easier: 'lunge', needs: ['dumbbells'], perSide: true }),
  calf_raise: e('legs', 'reps', 3.0, ['calves'], { harder: ['db_calf_raise'] }),
  db_calf_raise: e('legs', 'reps', 3.5, ['calves'], { easier: 'calf_raise', needs: ['dumbbells'] }),

  pullup: e('pull', 'reps', 8.0, ['back', 'biceps'], { easier: 'row_inverted', harder: ['pullup_wide'], needs: ['pullup_bar'] }),
  row_inverted: e('pull', 'reps', 5.0, ['back', 'biceps'], { harder: ['pullup'], needs: ['table'] }),
  dead_hang: e('pull', 'seconds', 4.0, ['back', 'shoulders'], { harder: ['pullup_negative'], needs: ['pullup_bar'] }),
  pullup_negative: e('pull', 'reps', 8.0, ['back', 'biceps'], { easier: 'dead_hang', harder: ['chinup'], needs: ['pullup_bar'] }),
  chinup: e('pull', 'reps', 8.0, ['biceps', 'back'], { easier: 'pullup_negative', harder: ['pullup'], needs: ['pullup_bar'] }),
  pullup_wide: e('pull', 'reps', 8.5, ['back'], { easier: 'pullup', needs: ['pullup_bar'] }),
  superman: e('pull', 'reps', 3.0, ['lowerback', 'glutes'], { harder: ['back_extension'] }),
  back_extension: e('pull', 'reps', 3.0, ['lowerback', 'glutes'], { easier: 'superman' }),
  towel_row: e('pull', 'reps', 3.5, ['back', 'biceps']),
  db_row: e('pull', 'reps', 5.0, ['back', 'biceps'], { needs: ['dumbbells'], perSide: true }),
  band_row: e('pull', 'reps', 3.5, ['back', 'biceps'], { needs: ['bands'] }),
  band_pullapart: e('pull', 'reps', 3.0, ['shoulders', 'back'], { needs: ['bands'] }),
  db_floor_press: e('push', 'reps', 5.0, ['chest', 'triceps'], { needs: ['dumbbells'] }),
  db_shoulder_press: e('push', 'reps', 5.0, ['shoulders', 'triceps'], { needs: ['dumbbells'] }),
  db_curl: e('arms', 'reps', 3.5, ['biceps'], { needs: ['dumbbells'] }),
  db_hammer_curl: e('arms', 'reps', 3.5, ['biceps'], { needs: ['dumbbells'] }),
  db_concentration_curl: e('arms', 'reps', 3.0, ['biceps'], { needs: ['dumbbells', 'chair'], perSide: true }),
  db_triceps_extension: e('arms', 'reps', 3.5, ['triceps'], { needs: ['dumbbells'] }),
  db_lateral_raise: e('push', 'reps', 3.5, ['shoulders'], { needs: ['dumbbells'] }),
  db_front_raise: e('push', 'reps', 3.5, ['shoulders'], { needs: ['dumbbells'] }),
  db_rear_fly: e('pull', 'reps', 3.5, ['shoulders', 'back'], { needs: ['dumbbells'] }),
  db_shrug: e('pull', 'reps', 3.0, ['back', 'shoulders'], { needs: ['dumbbells'] }),

  burpee: e('cardio', 'seconds', 10.0, ['cardio', 'quads', 'chest'], { easier: 'mountain' }),
  jumping_jack: e('cardio', 'seconds', 8.0, ['cardio', 'calves'], { harder: ['burpee'] }),
  high_knees: e('cardio', 'seconds', 8.0, ['cardio', 'hipflexors']),
  skater: e('cardio', 'seconds', 7.0, ['cardio', 'glutes', 'quads']),
  run_easy: e('cardio', 'seconds', 8.3, ['cardio'], { easier: 'walk_brisk', harder: ['run_tempo'] }),
  run_tempo: e('cardio', 'seconds', 10.0, ['cardio'], { easier: 'run_easy', harder: ['run_interval'] }),
  run_interval: e('cardio', 'seconds', 11.0, ['cardio'], { easier: 'run_tempo' }),
  walk_brisk: e('cardio', 'seconds', 4.3, ['cardio'], { harder: ['run_easy'] }),
  rope: e('cardio', 'seconds', 11.0, ['cardio', 'calves'], { easier: 'jumping_jack', needs: ['rope'] }),
  bike: e('cardio', 'seconds', 7.5, ['cardio', 'quads'], { needs: ['bike'] }),
  rower: e('cardio', 'seconds', 7.0, ['cardio', 'back'], { needs: ['rower'] }),

  mob_arm_circles: e('mobility', 'seconds', 2.5, ['shoulders']),
  mob_wrists: e('mobility', 'seconds', 2.0, ['shoulders']),
  mob_catcow: e('mobility', 'seconds', 2.3, ['lowerback', 'abs']),
  mob_hip_circles: e('mobility', 'seconds', 2.5, ['hipflexors', 'glutes']),
  mob_lunge_rotation: e('mobility', 'seconds', 2.8, ['hipflexors', 'back'], { perSide: true }),
  mob_child: e('mobility', 'seconds', 2.0, ['back', 'lowerback']),
  mob_cobra: e('mobility', 'seconds', 2.0, ['abs']),
  mob_chest: e('mobility', 'seconds', 2.0, ['chest', 'shoulders']),
  mob_hamstring: e('mobility', 'seconds', 2.0, ['hamstrings']),
  mob_quad: e('mobility', 'seconds', 2.0, ['quads'], { perSide: true }),
};

export const EXERCISES: readonly Exercise[] = (Object.keys(CATALOG) as ExerciseId[]).map((id) => ({ id, ...CATALOG[id] }));

export function exercise(id: string): Exercise | undefined {
  const entry = CATALOG[id as ExerciseId];
  return entry ? { id: id as ExerciseId, ...entry } : undefined;
}

/** Push-up variants whose repetitions count towards the all-time record (full difficulty or harder). */
export const RECORD_PUSHUPS: ReadonlySet<string> = new Set([
  'pushup_std',
  'pushup_wide',
  'pushup_diamond',
  'pushup_decline',
  'pushup_archer',
  'pushup_pseudo',
]);

/** Every push-up variant counts towards the total volume. */
export const ALL_PUSHUPS: ReadonlySet<string> = new Set([...RECORD_PUSHUPS, 'pushup_wall', 'pushup_incline', 'pushup_knee']);

export const PLANKS: ReadonlySet<string> = new Set(['plank', 'plank_knee', 'plank_reach', 'plank_side', 'hollow_hold']);

export const isAvailable = (ex: Exercise, equipment: readonly Equipment[]) => (ex.needs ?? []).every((n) => equipment.includes(n));
