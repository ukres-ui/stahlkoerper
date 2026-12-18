/**
 * The Funken as something you can see: the Glut-Münze (a coin of glowing steel), a counter that counts and pulses,
 * and the compact purse on the home screen. Reusable wherever Funken are shown or paid out.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { num } from '../../i18n/format';
import { Icon } from '../design/icons';

const calm = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The symbol of the Funken: the line symbol "spark" (a small four-pointed star), the same everywhere and in the text colour.
 * Only a big picture (from 96 px, for example on a story slide) keeps the painted coin made with Dunkelkammer.
 */
export function GlutCoin({ size = 28, class: extra }: { size?: number; class?: string }) {
  const cls = `glut-coin${extra ? ` ${extra}` : ''}`;
  if (size < 96) return <Icon name="spark" size={size} class={cls} />;
  return (
    <img
      class={cls}
      src={`${import.meta.env.BASE_URL}art/funke.webp`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

/** Counts from the last shown value to the new one and reports the direction of the change. */
const seen = new Map<string, number>();

function useCounted(value: number, duration: number, remember?: string): [number, 'gain' | 'spend' | ''] {
  // A remembered counter starts where it was last seen, so Funken earned elsewhere are counted in on return.
  const first = (remember ? seen.get(remember) : undefined) ?? value;
  const [shown, setShown] = useState(first);
  const [mood, setMood] = useState<'gain' | 'spend' | ''>('');
  const last = useRef(first);
  useEffect(() => {
    const begin = last.current;
    if (remember) seen.set(remember, value);
    if (begin === value) return;
    last.current = value;
    setMood(value > begin ? 'gain' : 'spend');
    const done = setTimeout(() => setMood(''), 900);
    if (calm()) {
      setShown(value);
      return () => clearTimeout(done);
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(Math.round(begin + (value - begin) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, [value, duration, remember]);
  return [shown, mood];
}

interface CounterProps {
  value: number;
  /** Coin size in px; the number scales with it. */
  size?: number;
  label?: string;
  onClick?: (event: MouseEvent) => void;
  class?: string;
  coinRef?: (el: HTMLElement | null) => void;
  /** Name under which the last shown value is kept while the counter is not on screen. */
  remember?: string;
}

/** Coin plus number. Counts when the value changes: the coin flares on a gain and dips when Funken are spent. */
export function FunkenCounter({ value, size = 28, label, onClick, class: extra, coinRef, remember }: CounterProps) {
  const [shown, mood] = useCounted(value, 800, remember);
  const style = { '--coin': `${size}px` } as JSX.CSSProperties;
  const body = (
    <>
      <span class="funken-coin" ref={coinRef}>
        <GlutCoin size={size} />
      </span>
      <span class="funken-num num">{num(shown)}</span>
    </>
  );
  const cls = `funken-counter${mood ? ` ${mood}` : ''}${extra ? ` ${extra}` : ''}`;
  return onClick ? (
    <button type="button" class={cls} style={style} onClick={onClick} aria-label={label}>
      {body}
    </button>
  ) : (
    <span class={cls} style={style} role="img" aria-label={label}>
      {body}
    </span>
  );
}
