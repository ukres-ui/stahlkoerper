/** The moment a sixpack level is reached, and what it opens up. */
import { useEffect } from 'preact/hooks';
import { levelNews, SIXPACK } from '../../domain/programs';
import { dyn } from '../../i18n/dynamic.de';
import { exerciseName } from '../../i18n/exercises.de';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Abs } from './Abs';
import { trainingContext } from './plan';
import '../design/dynamic.css';

/** New exercises and changes of a level, in words. Empty on the high levels, where only the repetitions grow. */
export function newsOf(level: number): string[] {
  const news = levelNews(level, trainingContext());
  return [
    ...news.unlocked.map(exerciseName),
    ...(news.moreExercises ? [dyn.moreExercises] : []),
    ...(news.moreLaps ? [dyn.moreLaps] : []),
    ...(news.shorterRest ? [dyn.shorterRest] : []),
  ];
}

export function LevelUp({ level }: { level: number }) {
  const news = newsOf(level);
  useEffect(() => {
    // After the fanfare of the finished workout.
    const timer = setTimeout(() => {
      sounds.badge();
      haptics.success();
    }, 900);
    return () => clearTimeout(timer);
  }, []);
  return (
    <section class="six-up forged" role="status">
      <Abs progress={(level - 1) / SIXPACK.maxLevel} label={dyn.levelAria(level)} ignite />
      <div class="grow">
        <h2>{dyn.levelUp(level)}</h2>
        {news.length ? (
          <>
            <p class="small muted">{dyn.levelOpens}</p>
            <ul>
              {news.map((item, i) => (
                <li key={item} style={{ '--i': i }}>
                  {item}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p class="small">{dyn.levelKeep}</p>
        )}
      </div>
    </section>
  );
}
