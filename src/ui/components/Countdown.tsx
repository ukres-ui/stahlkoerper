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
  useEffect(() => {
    if (paused) return;
    if (value > 0) {
      sounds.tick();
      haptics.tap();
      speak(String(value), { interrupt: true, rate: 1.2, priority: 'count', context: 'countdown' });
    } else {
      sounds.go();
      haptics.success();
      speak(player.go, { interrupt: true, priority: 'count' });
    }
    const timer = setTimeout(() => (value > 0 ? setValue(value - 1) : done.current()), value > 0 ? 1000 : 550);
    return () => clearTimeout(timer);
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
