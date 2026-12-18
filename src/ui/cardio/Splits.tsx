/** Time of every full kilometre as thin bars; the fastest one is drawn in the full text colour. */
import { clock } from '../../i18n/format';

export function Splits({ splits }: { splits: number[] }) {
  const fastest = Math.min(...splits);
  const slowest = Math.max(...splits);
  return (
    <ol class="splits">
      {splits.map((s, i) => (
        <li key={i}>
          <span class="num">{i + 1} km</span>
          <span class="split-bar">
            <i
              class={s === fastest ? 'best' : ''}
              style={{ transform: `scaleX(${slowest === fastest ? 1 : 0.4 + (0.6 * (slowest - s)) / (slowest - fastest)})`, animationDelay: `${i * 60}ms` }}
            />
          </span>
          <span class="num">{clock(s)}</span>
        </li>
      ))}
    </ol>
  );
}
