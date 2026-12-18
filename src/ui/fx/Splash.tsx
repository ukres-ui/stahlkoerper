/**
 * Opening of the app: ink is painted. The ring and the S draw themselves as strokes, then the name fades in.
 * About two seconds, a tap skips it, with reduced motion it is gone at once. Once per app start.
 */
import { useEffect, useState } from 'preact/hooks';
import { feiern } from '../../i18n/feiern.v2.de';
import { Logo } from '../components/Logo';
import '../design/story.css';

let shown = false;

/** When the splash starts to leave, and how long the leaving takes (see .fx-splash in story.css). */
const HOLD_MS = 1750;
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
      <Logo size={120} animated />
      <div class="fx-splash-word">{feiern.splash.name}</div>
      <i class="fx-splash-line" />
    </div>
  );
}
