/** The cave with the dragon in it. A tap gets a reaction; seven quick taps make it sneeze. */
import { useRef } from 'preact/hooks';
import type { Mood, Stage } from '../../domain/pet';
import { pet as text } from '../../i18n/pet.de';
import { haptics } from '../../services/haptics';
import { toast } from '../components/overlay';
import { Icon } from '../design/icons';
import { dragonArt } from './model';
import { calm, emit } from './particles';
import { voice } from './voice';

/** Whole-picture moves from the bottom centre, so the dragon seems to move on its own spot. */
const MOVES = {
  hop: [
    { transform: 'scale(1.06)' },
    { transform: 'scale(1.12, 1.01)', offset: 0.14 },
    { transform: 'translateY(-4%) scale(1.04, 1.12)', offset: 0.42 },
    { transform: 'translateY(0) scale(1.11, 1.03)', offset: 0.7 },
    { transform: 'scale(1.06)' },
  ],
  wiggle: [
    { transform: 'scale(1.1) rotate(0)' },
    { transform: 'scale(1.12) rotate(-3deg)', offset: 0.2 },
    { transform: 'scale(1.12) rotate(2.600deg)', offset: 0.45 },
    { transform: 'scale(1.1) rotate(-1.500deg)', offset: 0.7 },
    { transform: 'scale(1.06) rotate(0)' },
  ],
  lean: [{ transform: 'scale(1.06)' }, { transform: 'scale(1.2) translateY(2%)', offset: 0.45 }, { transform: 'scale(1.18) translateY(2%)', offset: 0.65 }, { transform: 'scale(1.06)' }],
  wobble: [
    { transform: 'scale(1.1) rotate(0)' },
    { transform: 'scale(1.1) rotate(-4deg)', offset: 0.18 },
    { transform: 'scale(1.1) rotate(3.500deg)', offset: 0.4 },
    { transform: 'scale(1.1) rotate(-2.500deg)', offset: 0.62 },
    { transform: 'scale(1.1) rotate(1.200deg)', offset: 0.82 },
    { transform: 'scale(1.06) rotate(0)' },
  ],
} satisfies Record<string, Keyframe[]>;

export function DragonStage({ stage, mood, name, ready }: { stage: Stage; mood: Mood; name: string; ready: boolean }) {
  const fx = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const taps = useRef<number[]>([]);
  const turn = useRef(0);

  const move = (kind: keyof typeof MOVES, duration = 620) => {
    if (!calm()) img.current?.animate?.(MOVES[kind], { duration, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' });
  };

  const tap = () => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 3500), now];
    haptics.tap();
    if (taps.current.length >= 7) {
      taps.current = [];
      haptics.success();
      voice.puff();
      move('wiggle', 800);
      emit(fx.current, 'flame', 26, 50, 52, 170, 190);
      emit(fx.current, stage === 1 ? 'shell' : 'spark', 20, 50, 50, 190, 150);
      toast(stage === 1 ? text.knockBack : text.sneeze(name));
      return;
    }
    const step = turn.current++;
    if (stage === 1) {
      voice.knock();
      move('wobble');
      if (step % 3 === 2) {
        window.setTimeout(() => {
          voice.knock();
          move('wobble', 420);
        }, 520);
        emit(fx.current, 'spark', 10, 50, 45, 100, 70);
      }
      return;
    }
    if (mood === 'night') {
      voice.purr();
      move('lean', 900);
      emit(fx.current, 'heart', 2, 50, 38, 40, 70);
      return;
    }
    switch (step % 4) {
      case 0:
        voice.chirp();
        move('hop');
        emit(fx.current, 'heart', 6, 50, 36, 80, 100);
        break;
      case 1:
        voice.purr();
        move('lean', 900);
        emit(fx.current, 'heart', 3, 50, 34, 50, 80);
        break;
      case 2:
        voice.puff();
        move('wiggle');
        emit(fx.current, 'flame', 14, 50, 48, 110, 110);
        break;
      default:
        voice.chirp();
        move('wiggle');
        emit(fx.current, 'spark', 18, 50, 55, 150, 120);
    }
  };

  return (
    <div class={`pet-cave mood-${mood}${ready ? ' ready' : ''}`}>
      <button type="button" class="pet-body" onClick={tap} aria-label={stage === 1 ? text.knock : text.pat(name)}>
        <img ref={img} class="pet-img" src={dragonArt(stage)} alt="" width={420} height={420} draggable={false} />
      </button>
      <span class="pet-tint" aria-hidden="true" />
      <span class="pet-embers" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ '--x': `${(i * 37 + 7) % 100}%`, '--d': `${4 + ((i * 7) % 5)}s`, '--w': `${-((i * 13) % 9)}s`, '--s': `${3 + (i % 3)}px` }} />
        ))}
      </span>
      {(mood === 'night' || mood === 'sleepy') && (
        <span class="pet-zzz" aria-hidden="true">
          <b>z</b>
          <b>z</b>
          <b>z</b>
        </span>
      )}
      {(mood === 'hungry' || mood === 'cold') && (
        <span class="pet-bubble" aria-hidden="true">
          <Icon name={mood === 'hungry' ? 'dumbbell' : 'flame'} size={30} />
        </span>
      )}
      <div class="pet-fx" ref={fx} aria-hidden="true" />
    </div>
  );
}
