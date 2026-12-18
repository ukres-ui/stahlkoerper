/**
 * Opening of the app, about three seconds: the ring with its ten stations appears, the arc runs round and the dot lands,
 * the S is painted like ink, the name is written letter by letter. A tap skips it, with reduced motion it is gone at once.
 * Once per app start.
 */
import { useEffect, useState } from 'preact/hooks';
import { feiern } from '../../i18n/feiern.v2.de';
import { Logo } from '../components/Logo';
import { LOGO_DOT } from '../components/logo-art';
import '../design/story.css';

let shown = false;

/** Ten stations round the ring (like the ten stops on the way to 100); the first eight are "reached", as far as the arc runs. */
const STATIONS = 10;
const REACHED = 8;
const tick = (i: number) => {
  const a = ((-90 + (i * 360) / STATIONS) * Math.PI) / 180;
  const at = (r: number) => `${(24 + r * Math.cos(a)).toFixed(2)}`;
  const aty = (r: number) => `${(24 + r * Math.sin(a)).toFixed(2)}`;
  return { x1: at(25.2), y1: aty(25.2), x2: at(27.8), y2: aty(27.8) };
};

/** When the splash starts to leave, and how long the leaving takes (see .fx-splash in story.css). */
const HOLD_MS = 3000;
const LEAVE_MS = 300;

export function Splash() {
  const [state, setState] = useState<'show' | 'leave' | 'gone'>(() => {
    const skip =
      shown ||
      document.documentElement.dataset.motion === 'reduced' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    return skip ? 'gone' : 'show';
  });

  useEffect(() => {
    if (state !== 'show') return;
    shown = true;
    const leave = setTimeout(() => setState('leave'), HOLD_MS);
    return () => clearTimeout(leave);
  }, [state]);

  useEffect(() => {
    if (state !== 'leave') return;
    const done = setTimeout(() => setState('gone'), LEAVE_MS);
    return () => clearTimeout(done);
  }, [state]);

  if (state === 'gone') return null;
  return (
    <div class={`fx-splash${state === 'leave' ? ' leave' : ''}`} onClick={() => setState((s) => (s === 'show' ? 'leave' : s))} aria-hidden="true">
      <div class="fx-splash-mark">
        <svg class="fx-splash-dial" viewBox="0 0 48 48" aria-hidden="true">
          {Array.from({ length: STATIONS }, (_, i) => (
            <line key={i} class={`fx-tick${i < REACHED ? ' on' : ''}`} style={{ '--i': i }} {...tick(i)} />
          ))}
          <circle class="fx-ripple" cx={LOGO_DOT[0]} cy={LOGO_DOT[1]} r="2.4" />
        </svg>
        <Logo size={120} animated />
      </div>
      <div class="fx-splash-word">
        {[...feiern.splash.name].map((letter, i) => (
          <span key={i} style={{ '--i': i }}>
            {letter}
          </span>
        ))}
      </div>
      <i class="fx-splash-line" />
      <p class="fx-splash-tag voice">{feiern.splash.tag}</p>
    </div>
  );
}
