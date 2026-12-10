/** The week as a road at dusk: the runner gets closer to the flag with every kilometre. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { fixed } from '../../i18n/format';
import { cardioUi as text } from '../../i18n/cardio.de';
import { Art } from '../design/icons';
import { calm } from './leaflet';

const ROAD = 'M10 102C70 102 62 74 124 74S196 104 238 84S262 54 304 50';

export function GoalRoad({ km, goal, from = 0 }: { km: number; goal: number; from?: number }) {
  const path = useRef<SVGPathElement>(null);
  const done = useRef<SVGPathElement>(null);
  const runner = useRef<HTMLSpanElement>(null);
  const shown = useRef(Math.min(1, from / goal));
  const target = Math.min(1, km / goal);
  const [reached, setReached] = useState(false);

  // The road fills up and the runner follows its bends.
  useEffect(() => {
    const p = path.current;
    if (!p) return;
    const length = p.getTotalLength();
    const begin = shown.current;
    const duration = calm() ? 0 : 1400;
    const place = (ratio: number) => {
      shown.current = ratio;
      const at = p.getPointAtLength(length * ratio);
      if (runner.current) {
        runner.current.style.left = `${(at.x / 340) * 100}%`;
        runner.current.style.top = `${(at.y / 116) * 100}%`;
      }
      done.current?.style.setProperty('stroke-dashoffset', String(100 - ratio * 100));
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

  return (
    <div class={`goal-road${reached ? ' reached' : ''}`} role="progressbar" aria-label={text.goalLabel(fixed(km, 1), goal)} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal, Math.round(km * 10) / 10)}>
      <svg viewBox="0 0 340 116" aria-hidden="true">
        <circle class="sun" cx="232" cy="46" r="19" />
        <path class="hill far" d="M0 66Q44 36 92 58T190 50T278 56T340 40V116H0Z" />
        <path class="hill near" d="M0 88Q60 62 128 90T252 78T340 88V116H0Z" />
        <path ref={path} class="road" d={ROAD} />
        <path ref={done} class="road-done" d={ROAD} pathLength={100} />
        <path class="road-mid" d={ROAD} />
        <g class="flag" transform="translate(308 50)">
          <path d="M0 0V-34" />
          <path class="cloth" d="M1 -34h22l-6 7 6 7H1z" />
        </g>
      </svg>
      <span ref={runner} class="goal-runner">
        <Art name="run" size={40} />
      </span>
    </div>
  );
}
