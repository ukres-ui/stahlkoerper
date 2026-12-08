/** Short opening: the barbell slams in and the flame ignites. A tap skips it. */
import { useEffect, useState } from 'preact/hooks';
import { Logo } from '../components/Logo';
import { burstAt } from './sparks';

let shown = false;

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
    const strike = setTimeout(() => burstAt(window.innerWidth / 2, window.innerHeight / 2 + 50, 18), 430);
    const leave = setTimeout(() => setState('leave'), 1150);
    return () => {
      clearTimeout(strike);
      clearTimeout(leave);
    };
  }, [state]);

  useEffect(() => {
    if (state !== 'leave') return;
    const done = setTimeout(() => setState('gone'), 320);
    return () => clearTimeout(done);
  }, [state]);

  if (state === 'gone') return null;
  return (
    <div class={`splash${state === 'leave' ? ' leave' : ''}`} onClick={() => setState('leave')} aria-hidden="true">
      <Logo size={132} animated />
      <div class="splash-word">Stahlkörper</div>
    </div>
  );
}
