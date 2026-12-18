/** What got harder or lighter since the last time, and why. */
import type { Target } from '../../domain/progression';
import { exerciseName } from '../../i18n/exercises.de';
import { dyn, whyText } from '../../i18n/dynamic.de';
import { Icon } from '../design/icons';
import { changeText } from './plan';
import '../design/dynamic.css';

export function Changes({ targets, limit = 6 }: { targets?: Target[]; limit?: number }) {
  if (!targets?.length) return null;
  const list = targets.filter((t) => t.change === 'up' || t.change === 'down').flatMap((t) => (changeText(t) ? [{ target: t, text: changeText(t)! }] : []));
  list.sort((a, b) => Number(b.target.change === 'up') - Number(a.target.change === 'up'));
  const fresh = targets.every((t) => t.change === 'new');
  const title = fresh ? dyn.firstTime : list.some((l) => l.target.change === 'up') ? dyn.harder : list.length ? dyn.lighter : dyn.asBefore;
  return (
    <div class="dy-changes">
      <p class={`dy-changes-title${list.length ? '' : ' quiet'}`}>{title}</p>
      {list.length > 0 && (
        <ul>
          {list.slice(0, limit).map(({ target, text }, i) => (
            <li key={target.exerciseId} class={target.change} style={{ '--i': i }}>
              <span>{exerciseName(target.exerciseId)}</span>
              <b class="num">
                {target.change === 'up' && <Icon name="up" size={14} />}
                {target.change === 'down' && <Icon name="down" size={14} />}
                {text}
              </b>
              <small>{whyText[target.why]}</small>
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && <p class="tiny muted">{dyn.moreChanges(list.length - limit)}</p>}
      {!fresh && !list.length && <p class="small muted">{dyn.nextSame}</p>}
    </div>
  );
}
