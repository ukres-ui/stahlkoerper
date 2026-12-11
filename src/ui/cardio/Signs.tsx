/** German town signs: the yellow one you leave by (home struck through) and the one you arrive at. */
import { tripText as text } from '../../i18n/cardio.de';

const long = (name: string) => (name.length > 13 ? ' long' : '');

export function LeavingSign({ to, left, from }: { to: string; left?: string; from: string }) {
  return (
    <div class="signpost">
      <div class="town-sign">
        <p class={`ts-next${long(to)}`}>
          <b>{to}</b>
          {left && <span class="num">{left}</span>}
        </p>
        <p class={`ts-gone${long(from)}`}>
          <span>{from}</span>
          <span class="sr-only"> {text.left}</span>
        </p>
      </div>
    </div>
  );
}

export function ArrivalSign({ name, sub }: { name: string; sub?: string }) {
  return (
    <div class="signpost">
      <div class="town-sign arrive">
        <p class={`ts-here${long(name)}`}>
          <b>{name}</b>
          {sub && <span>{sub}</span>}
        </p>
      </div>
    </div>
  );
}
