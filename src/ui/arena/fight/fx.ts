/** Small helpers of the fight screen: motion preference and a number that counts to its new value. */
import { useEffect, useRef, useState } from 'preact/hooks';

export const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from `from` to `to` once `run` is true. `onStep` fires for every new whole number (a tick sound). */
export function useCountTo(from: number, to: number, run: boolean, ms = 1200, onStep?: (value: number) => void): number {
  const [shown, setShown] = useState(from);
  const step = useRef(onStep);
  step.current = onStep;
  useEffect(() => {
    if (!run) return;
    if (reducedMotion()) return setShown(to);
    let frame = 0;
    let begin: number | undefined;
    let last = from;
    const tick = (now: number) => {
      begin ??= now;
      const t = Math.min(1, (now - begin) / ms);
      const value = Math.round(from + (to - from) * (1 - (1 - t) ** 3));
      if (value !== last) {
        last = value;
        step.current?.(value);
      }
      setShown(value);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to, run, ms]);
  return shown;
}
