/** The week as a road at dusk: the runner gets closer to the flag with every kilometre. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { fixed } from '../../i18n/format';
import { cardioUi as text } from '../../i18n/cardio.de';
import { Art } from '../design/icons';
import { calm } from './leaflet';

export function GoalRoad({ km, goal, from = 0 }: { km: number; goal: number; from?: number }) {
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef(Math.min(1, from / goal));
  const target = Math.min(1, km / goal);
  const [reached, setReached] = useState(false);

  // The bar fills up and takes the runner along.
  useEffect(() => {
    const begin = shown.current;
    const duration = calm() ? 0 : 1400;
    const place = (ratio: number) => {
      shown.current = ratio;
      root.current?.style.setProperty('--p', String(ratio));
      setReached(ratio >= 1);
    };
    let frame = 0;
    let start: number | undefined;
    const step = (now: number) => {
      start ??= now + 200;
      const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      place(begin + (target - begin) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    place(begin);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  const art = `url(${import.meta.env.BASE_URL}art/scene/weekgoal.webp)`;
  return (
    <div ref={root} class={`goal-road${reached ? ' reached' : ''}`} style={{ '--art': art, '--p': shown.current }} role="progressbar" aria-label={text.goalLabel(fixed(km, 1), goal)} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal, Math.round(km * 10) / 10)}>
      <div class="gr-lane" aria-hidden="true">
        <span class="gr-track">
          <i />
        </span>
        <Art name="flag" size={40} class="gr-flag" />
        <span class="goal-runner">
          <Art name="run" size={34} />
        </span>
      </div>
    </div>
  );
}
