/** 3, 2, 1, Los: one huge thin number, a hairline ring that widens behind it. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { player } from '../../i18n/de';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak } from '../../services/speech';

export function Countdown({ from = 3, onDone, label, paused }: { from?: number; onDone: () => void; label?: string; paused?: boolean }) {
  const [value, setValue] = useState(from);
  const done = useRef(onDone);
  done.current = onDone;
  /** The number that was already announced: going on after a pause must not say it again. */
  const announced = useRef<number>();
  /** How long the number on screen still had to stay when the pause came. */
  const rest = useRef<{ value: number; ms: number }>();
  useEffect(() => {
    if (paused) return;
    if (announced.current !== value) {
      announced.current = value;
      if (value > 0) {
        sounds.tick();
        haptics.tap();
        speak(String(value), { interrupt: true, rate: 1.2, priority: 'count', context: 'countdown' });
      } else {
        sounds.go();
        haptics.success();
        speak(player.go, { interrupt: true, priority: 'count' });
      }
    }
    const wait = rest.current?.value === value ? rest.current.ms : value > 0 ? 1000 : 550;
    rest.current = undefined;
    const started = performance.now();
    const timer = setTimeout(() => (value > 0 ? setValue(value - 1) : done.current()), wait);
    return () => {
      clearTimeout(timer);
      rest.current = { value, ms: Math.max(0, wait - (performance.now() - started)) };
    };
  }, [value, paused]);
  return (
    <div class="countdown" role="timer" aria-live="assertive">
      {label && <p class="countdown-label voice">{label}</p>}
      <div key={value} class={`countdown-number display${value > 0 ? '' : ' go'}`}>
        <span class="shockwave" aria-hidden="true" />
        {value > 0 ? value : player.go}
      </div>
    </div>
  );
}
