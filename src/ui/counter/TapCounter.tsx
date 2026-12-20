/** Counting by touch: the phone lies under the face and the nose taps the screen. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { common, counter as text } from '../../i18n/de';
import { zaehler } from '../../i18n/zaehler.v2.de';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { Button, IconButton } from '../components/base';
import { confirmDialog } from '../components/overlay';
import { burstAt } from '../fx/sparks';
import type { CountResult } from './types';

/** Faster than this is a bounce of the nose, not a new repetition. */
const MIN_GAP_MS = 500;

export function TapCounter({ target, onDone, onCancel, onCount }: { target?: number; onDone: (r: CountResult) => void; onCancel: () => void; onCount?: (reps: number) => void }) {
  const [count, setCount] = useState(0);
  useEffect(() => onCount?.(count), [count]);
  const times = useRef<number[]>([]);
  const start = useRef(0);

  useEffect(() => keepScreenOn(), []);

  const tap = (event: PointerEvent) => {
    event.preventDefault();
    const now = performance.now();
    const last = times.current[times.current.length - 1];
    if (last !== undefined && now - start.current - last < MIN_GAP_MS) return;
    if (!times.current.length) {
      unlockAudio();
      unlockSpeech();
      start.current = now;
    }
    times.current.push(now - start.current);
    const next = times.current.length;
    setCount(next);
    sounds.rep(next);
    haptics.rep();
    speak(String(next), { interrupt: true, rate: 1.35, priority: 'count' });
    burstAt(event.clientX, event.clientY, 12);
  };

  const undo = () => {
    times.current.pop();
    setCount(times.current.length);
  };

  const cancel = async () => {
    if (count && !(await confirmDialog({ title: text.quit, text: text.quitText, danger: true }))) return;
    onCancel();
  };

  return (
    <main class="fullscreen">
      <header class="page-head">
        <IconButton icon="left" label={common.close} onClick={() => void cancel()} />
        <h1>{text.modes.tap}</h1>
      </header>
      <button type="button" class="fs-body zk-tap" onPointerDown={tap} onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && tap(new PointerEvent('pointerdown'))}>
        <b key={count} class="zk-bignum display" aria-label={`${count} ${common.reps}`}>
          {count}
        </b>
        <span class="zk-caption">{target ? `${common.reps}${zaehler.goalSuffix(target)}` : common.reps}</span>
        <span class="voice">{text.tapZone}</span>
      </button>
      <footer class="fs-actions row">
        <Button variant="ghost" icon="minus" onClick={undo} disabled={!count}>
          1
        </Button>
        <Button
          variant="primary"
          class="grow"
          disabled={!count}
          onClick={() => onDone({ source: 'tap', reps: count, repTimes: times.current.map(Math.round) })}
        >
          {text.finishSet}
        </Button>
      </footer>
    </main>
  );
}
