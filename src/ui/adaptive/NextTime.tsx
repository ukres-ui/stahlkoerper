/** After training: what changes the next time these exercises come up. */
import { ALL_PUSHUPS, exercise, type ExerciseId } from '../../domain/exercises';
import { targetFor } from '../../domain/progression';
import { exerciseName } from '../../i18n/exercises.de';
import { dyn, whyText } from '../../i18n/dynamic.de';
import { buildAny, changeText, trainingContext } from './plan';
import '../design/dynamic.css';

export function NextTime({ ids, workoutKey }: { ids: ExerciseId[]; workoutKey: string }) {
  const ctx = trainingContext();
  const own = [...new Set(ids)].filter((id) => {
    const family = exercise(id)?.family;
    return family !== 'cardio' && family !== 'mobility' && !ALL_PUSHUPS.has(id) && ctx.histories.has(id);
  });
  if (!own.length) return null;
  // A focus workout or program comes back with the same exercises: ask it, it also knows about harder
  // variations. The sixpack days rotate, so there each exercise answers for itself.
  const built = workoutKey === 'core' ? undefined : buildAny(workoutKey)?.targets;
  const list = own.flatMap((id) => {
    const target = built?.find((t) => t.exerciseId === id || t.last?.exerciseId === id) ?? targetFor(id, ctx);
    const text = changeText(target);
    return text ? [{ target, text }] : [];
  });
  return (
    <section class="panel dy-changes" aria-live="polite">
      <h3>{dyn.nextTime}</h3>
      {list.length ? (
        <ul>
          {list.map(({ target, text }, i) => (
            <li key={target.exerciseId} class={target.change} style={{ '--i': i }}>
              <span>{exerciseName(target.exerciseId)}</span>
              <b class="num">{text}</b>
              <small>{whyText[target.why]}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p class="small muted">{dyn.nextSame}</p>
      )}
    </section>
  );
}
