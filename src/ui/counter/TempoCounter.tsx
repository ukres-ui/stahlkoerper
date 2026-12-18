/** A beat sets the pace: low tone going down, high tone coming up. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { common, counter as text } from '../../i18n/de';
import { num } from '../../i18n/format';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak, unlockSpeech } from '../../services/speech';
import { keepScreenOn } from '../../services/wakelock';
import { Button, IconButton } from '../components/base';
import { Countdown } from '../components/Countdown';
import { confirmDialog, dialogOpen } from '../components/overlay';
import { zaehler } from '../../i18n/zaehler.v2.de';
import type { CountResult } from './types';
import { keep, recall } from '../remember';

export function TempoCounter({ target, onDone, onCancel, onCount }: { target?: number; onDone: (r: CountResult) => void; onCancel: () => void; onCount?: (reps: number) => void }) {
  const [seconds, setSeconds] = useState(() => recall('tempo', 3));
  const [stage, setStage] = useState<'setup' | 'countdown' | 'running'>('setup');
  const [count, setCount] = useState(0);
  const [phase, setPhase] = useState<'down' | 'up'>('down');
  const counted = useRef(0);
  useEffect(() => onCount?.(count), [count]);

  useEffect(() => keepScreenOn(), []);

  useEffect(() => {
    if (stage !== 'running') return;
    const half = (seconds * 1000) / 2;
    let down = true;
    sounds.tick();
    setPhase('down');
    const timer = setInterval(() => {
      if (dialogOpen()) return;
      down = !down;
      setPhase(down ? 'down' : 'up');
      if (down) {
        counted.current += 1;
        setCount(counted.current);
        haptics.rep();
        speak(String(counted.current), { interrupt: true, rate: 1.3, priority: 'count' });
        if (target && counted.current >= target) {
          clearInterval(timer);
          onDone({ source: 'tempo', reps: counted.current, tempoMs: seconds * 1000 });
          return;
        }
        sounds.tick();
      } else {
        sounds.rep(counted.current);
      }
    }, half);
    return () => clearInterval(timer);
  }, [stage]);

  const cancel = async () => {
    if (counted.current && !(await confirmDialog({ title: text.quit, text: text.quitText, danger: true }))) return;
    onCancel();
  };

  return (
    <main class="fullscreen">
      <header class="page-head">
        <IconButton icon="left" label={common.close} onClick={() => void cancel()} />
        <h1>{text.modes.tempo}</h1>
      </header>

      {stage === 'setup' && (
        <div class="fs-body center-body">
          <div class="metronome" style={{ animationDuration: `${seconds}s` }} aria-hidden="true">
            <i />
          </div>
          <p class="zk-bignum display">{num(seconds, 1)}</p>
          <p class="zk-caption">{zaehler.tempoLabel}</p>
          <input
            class="range"
            type="range"
            min="1.5"
            max="6"
            step="0.5"
            value={seconds}
            aria-label={text.tempoTitle}
            onInput={(e) => setSeconds(Number(e.currentTarget.value))}
          />
          <Button
            variant="primary"
            block
            icon="play"
            onClick={() => {
              unlockAudio();
              unlockSpeech();
              keep('tempo', seconds);
              setStage('countdown');
            }}
          >
            {text.startTempo}
          </Button>
        </div>
      )}

      {stage === 'countdown' && (
        <div class="fs-body center-body">
          <Countdown onDone={() => setStage('running')} label={text.holdPlank} />
        </div>
      )}

      {stage === 'running' && (
        <>
          <div class="fs-body center-body">
            <b class="zk-bignum display" key={count}>
              {count}
            </b>
            <p class="zk-caption">{zaehler.tempoCounted}</p>
            <div class={`pace-bar ${phase}`} style={{ '--half': `${seconds / 2}s` }}>
              <i />
            </div>
            <p class="voice zk-phase" aria-live="polite">
              {phase === 'down' ? text.tempoDown : text.tempoUp}
            </p>
          </div>
          <footer class="fs-actions">
            <Button
              variant="primary"
              block
              onClick={() => onDone({ source: 'tempo', reps: counted.current, tempoMs: seconds * 1000 })}
            >
              {text.stop}
            </Button>
          </footer>
        </>
      )}
    </main>
  );
}
