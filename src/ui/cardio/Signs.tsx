/** The place names of a trip as two quiet cards: the one you set off for (home struck through) and the one you arrive at. */
import { tripText as text } from '../../i18n/cardio.de';

const long = (name: string) => (name.length > 13 ? ' long' : '');

export function LeavingSign({ to, left, from }: { to: string; left?: string; from: string }) {
  return (
    <div class="signpost">
      <p class={`sign-next${long(to)}`}>
        <b>{to}</b>
        {left && <span class="num">{left}</span>}
      </p>
      <p class="sign-gone">
        <span>{from}</span>
        <span class="sr-only"> {text.left}</span>
      </p>
    </div>
  );
}

export function ArrivalSign({ name, sub }: { name: string; sub?: string }) {
  return (
    <div class="signpost arrive">
      <p class={`sign-here${long(name)}`}>
        <b>{name}</b>
        {sub && <span>{sub}</span>}
      </p>
    </div>
  );
}
