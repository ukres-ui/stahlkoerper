/** Connects the stored history with the growing programs, for the training page and the player. */
import { appData, derived, profile } from '../../data/store';
import { isMinor } from '../../domain/nutrition';
import { doneHistory, type Context, type LoadStep, type Target } from '../../domain/progression';
import { buildLoad } from '../../domain/dumbbells';
import { adaptWorkout, buildProgram, coreDays, focusWorkout, program, sixpackLevel, sixpackWorkout, type StrengthFocus } from '../../domain/programs';
import { exercise } from '../../domain/exercises';
import { programName } from '../../i18n/coach.de';
import { dyn, focusName } from '../../i18n/dynamic.de';
import { buildWorkout, type BuiltWorkout } from '../workout';

export interface Built extends BuiltWorkout {
  targets?: Target[];
}

export function trainingContext(): Context {
  const data = appData.value;
  const p = data.profile;
  return {
    today: derived.value.today,
    histories: doneHistory(data.sets, data.sessions, derived.value.stats.implausibleSets),
    equipment: p.equipment,
    inventory: p.dumbbells,
    // Without a birth year the careful weights apply.
    young: p.birthYear === undefined || isMinor(p),
  };
}

export const sixpackNow = () => sixpackLevel(coreDays(appData.value.sessions), derived.value.stats.longestPlankSec);

export const focusKey = (focus: StrengthFocus) => `focus-${focus}`;

/** Every `w` the player knows: the planned workouts, the ready-made programs and the growing ones. */
export function buildAny(key: string): Built | undefined {
  const d = derived.value;
  const data = appData.value;
  if (key === 'push' || key === 'test' || key === 'hiit' || key === 'mobility') return buildWorkout(key, d, profile.value);
  if (key === 'core') {
    const built = sixpackWorkout(trainingContext(), coreDays(data.sessions), d.stats.longestPlankSec);
    return { title: dyn.sixTitleLevel(built.workout.level!), ...built };
  }
  if (key.startsWith('focus-')) {
    const focus = key.slice(6) as StrengthFocus;
    if (!(focus in focusName)) return undefined;
    return { title: focusName[focus], ...focusWorkout(focus, trainingContext(), data.sessions, d.max) };
  }
  const info = program(key);
  if (info) {
    const workout = buildProgram(key);
    return workout && { title: programName(info.key, info.minutes), ...adaptWorkout(workout, trainingContext()) };
  }
  const built = buildWorkout(key, d, profile.value);
  return built && { ...built, ...adaptWorkout(built.workout, trainingContext()) };
}

/** "5 s länger", "3 kg statt 2 kg" ... Undefined when nothing changed or it is new. */
export function changeText(t: Target): string | undefined {
  if (t.change === 'new' || !t.last) return undefined;
  // Another variation: the name next to it already says which one.
  if (t.last.exerciseId !== t.exerciseId) return t.why === 'easier' ? dyn.easierStep : dyn.harderStep;
  if (t.load && t.last.kg !== undefined && Math.abs(t.load.kg - t.last.kg) > 0.01) return dyn.kgChange(t.load.kg, t.last.kg);
  if (t.extraSets) return dyn.oneMoreSet;
  const diff = t.amount - t.last.amount;
  if (!diff) return undefined;
  const timed = exercise(t.exerciseId)?.measure === 'seconds';
  if (diff > 0) return timed ? dyn.secondsMore(diff) : dyn.repsMore(diff);
  return timed ? dyn.secondsLess(-diff) : dyn.repsLess(-diff);
}

export const loadLabel = (load: LoadStep) => `${dyn.weight(load.count, load.kg)}${load.alternate ? ` ${dyn.perSide}` : ''}`;

/** How to put the dumbbells together: "Griff 1 kg, je Seite 2 kg". */
export function buildText(load: LoadStep): string {
  const parts = buildLoad(profile.value.dumbbells, load.kg, load.count);
  if (!parts) return '';
  const texts = parts.map((b) =>
    b.handleKg === undefined
      ? load.count === 2
        ? dyn.fixedTwo
        : dyn.fixedOne
      : dyn.build(
          b.handleKg,
          b.perSide.map((p) => `${p.count > 1 ? `${p.count} × ` : ''}${dyn.plate(p.kg)}`).join(' + '),
        ),
  );
  return [...new Set(texts)].join(' / ');
}
