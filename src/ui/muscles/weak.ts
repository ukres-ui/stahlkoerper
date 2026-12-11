/** Muscle groups that got little or nothing over the last weeks. */
import { addDays } from '../../domain/dates';
import { exercise, type Muscle } from '../../domain/exercises';
import type { DayKey, FocusId, SetLog } from '../../domain/types';

export const WEAK = { days: 21, minTrainingDays: 3, minSets: 4, share: 0.25 } as const;

export interface WeakSpot {
  /** Also the focus whose workout closes the gap. */
  group: FocusId;
  muscles: Muscle[];
  sets: number;
  /** Last day the group was trained at all; unset: never. */
  last?: DayKey;
}

const GROUPS: [FocusId, Muscle[]][] = [
  ['legs', ['quads', 'hamstrings', 'glutes', 'calves']],
  ['back', ['back', 'lowerback']],
  ['arms', ['biceps', 'triceps']],
  ['sixpack', ['abs', 'obliques']],
  ['shoulders', ['shoulders']],
  ['chest', ['chest']],
];

/** Undefined while there is too little to judge from; empty when nothing is neglected. Most neglected first. */
export function weakSpots(sets: readonly SetLog[], implausible: ReadonlySet<string>, today: DayKey): WeakSpot[] | undefined {
  const from = addDays(today, -(WEAK.days - 1));
  const trained = new Set<DayKey>();
  const count = new Map<FocusId, number>();
  const last = new Map<FocusId, DayKey>();
  for (const s of sets) {
    const ex = exercise(s.exerciseId);
    if (!ex || ex.family === 'mobility' || implausible.has(s.id) || s.day > today) continue;
    const recent = s.day >= from;
    if (recent) trained.add(s.day);
    for (const [group, muscles] of GROUPS) {
      if (!ex.muscles.some((m) => muscles.includes(m))) continue;
      if (s.day > (last.get(group) ?? '')) last.set(group, s.day);
      if (recent) count.set(group, (count.get(group) ?? 0) + 1);
    }
  }
  if (trained.size < WEAK.minTrainingDays) return undefined;
  const best = Math.max(0, ...count.values());
  const limit = Math.max(WEAK.minSets, best * WEAK.share);
  return GROUPS.map(([group, muscles]) => ({ group, muscles, sets: count.get(group) ?? 0, last: last.get(group) }))
    .filter((g) => g.sets < limit)
    .sort((a, b) => a.sets - b.sets)
    .slice(0, 3);
}
