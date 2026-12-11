/** For small movements: start them when something is really on screen, and never replay them for old news. */
import { useEffect, useRef, useState } from 'preact/hooks';

export const calm = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Last value shown under a name, for the whole session: a screen that is opened again does not start over. */
export const lastShown = new Map<string, number>();

/** True once the element has been on screen (above the tab bar). Stays true afterwards. */
export function useSeen<T extends Element>(threshold = 0.5) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setSeen(true);
      },
      { threshold, rootMargin: '0px 0px -72px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [seen, threshold]);
  return [ref, seen] as const;
}
