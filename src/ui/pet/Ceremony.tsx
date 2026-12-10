/** Hatching and growing: the old picture glows and shakes, a flash, then the new one. Once per stage. */
import { createPortal } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Stage } from '../../domain/pet';
import { pet as text } from '../../i18n/pet.de';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button } from '../components/base';
import { useOverlay } from '../components/overlay';
import { confetti } from '../fx/confetti';
import { dragonArt } from './model';
import { calm, emit } from './particles';
import { voice } from './voice';

const CHARGE_MS = 2600;

interface Props {
  from: Stage;
  to: Stage;
  name: string;
  /** Another stage is already waiting. */
  more: boolean;
  /** Called at the moment of the reveal, so a broken off ceremony plays again. */
  onReveal: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function Ceremony({ from, to, name, more, onReveal, onNext, onClose }: Props) {
  const [shown, setShown] = useState(false);
  const ref = useOverlay(onClose);
  const fx = useRef<HTMLDivElement>(null);
  const done = useRef(onReveal);
  done.current = onReveal;

  useEffect(() => {
    const reveal = () => {
      setShown(true);
      done.current();
      sounds.record();
      voice.chirp();
      haptics.record();
      confetti({ count: 150, origin: 'center', durationMs: 2600, style: 'sparks' });
      emit(fx.current, from === 1 ? 'shell' : 'flame', 28, 50, 50, 220, 200);
    };
    if (calm()) {
      reveal();
      return;
    }
    voice.swell(CHARGE_MS / 1000);
    // The cracks come closer together towards the end.
    const timers = [200, 800, 1300, 1700, 2000, 2250, 2420].map((at) =>
      window.setTimeout(() => {
        voice.crack();
        haptics.tap();
        emit(fx.current, from === 1 ? 'shell' : 'spark', 5, 50, 50, 150, 100);
      }, at),
    );
    timers.push(window.setTimeout(reveal, CHARGE_MS));
    return () => timers.forEach(clearTimeout);
  }, [from]);

  return createPortal(
    <div class={`cere ${shown ? 'reveal' : 'charge'}`} role="dialog" aria-modal="true" aria-label={from === 1 ? text.hatching : text.evolving} tabIndex={-1} ref={ref}>
      <div class="cere-stage">
        <span class="cere-rays" aria-hidden="true" />
        <div class="cere-orb">
          <img src={dragonArt(from)} alt="" class="cere-old" />
          <img src={dragonArt(to)} alt={shown ? text.stageNames[to] : ''} class="cere-new" />
        </div>
        <div class="pet-fx" ref={fx} aria-hidden="true" />
      </div>
      <div class="cere-words" aria-live="polite">
        <h2>{shown ? (from === 1 ? text.hatched(name) : text.evolved(name, to)) : from === 1 ? text.hatching : text.evolving}</h2>
        {shown && <p>{text.stageLine(to)}</p>}
      </div>
      <div class="cere-actions">
        {shown && (
          <Button variant="primary" block onClick={more ? onNext : onClose}>
            {more ? text.again : text.hello}
          </Button>
        )}
      </div>
      <span class="cere-flash" aria-hidden="true" />
    </div>,
    document.body,
  );
}
